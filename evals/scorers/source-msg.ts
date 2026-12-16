/**
 * Source Message Attribution Validation
 * 
 * Validates that:
 * 1. Loop source_msg matches an actual message in the dataset
 * 2. The message text actually contains the loop content
 * 3. Chat context is preserved (loop belongs to correct chat)
 * 4. Attribution is not hallucinated
 */

import { createScorer } from "evalite";
import type { Chat, Message, Output } from "../../src/types/index.js";
import type { Answers } from "../../src/validator/types.js";

export interface SourceMsgInput {
  chats: Chat[];
  messages: Message[];
  output: Output;
  expected: Answers;
}

/**
 * Validates that each loop's source_msg exists and is valid
 */
export const sourceMessageValidationScorer = createScorer<SourceMsgInput, undefined, undefined>({
  name: "Source Message Attribution Validity",
  scorer: ({ output: input }) => {
    const { chats, messages, output } = input;

    // Build lookup: message_id → message
    const msgMap = new Map(messages.map((m) => [m.id, m]));

    // Build lookup: message_id → chat_id
    const msgToChat = new Map(messages.map((m) => [m.id, m.chat_id]));

    // Build lookup: chat_id → chat
    const chatMap = new Map(chats.map((c) => [c.id, c]));

    let valid = 0;
    let invalid = 0;
    const issues: string[] = [];

    for (const loop of output.open_loops) {
      const sourceMsg = msgMap.get(loop.source_msg);

      if (!sourceMsg) {
        invalid++;
        issues.push(`Loop "${loop.title}": source_msg ${loop.source_msg} not found in dataset`);
        continue;
      }

      // Check chat consistency
      const loopChat = loop.chat_id;
      const msgChat = msgToChat.get(loop.source_msg);

      if (msgChat !== loopChat) {
        invalid++;
        issues.push(
          `Loop "${loop.title}": source_msg chat_id mismatch ` +
            `(loop in ${loopChat}, msg in ${msgChat})`
        );
        continue;
      }

      // Check if message text relates to loop (simple heuristic: title/key words in text)
      const msgText = sourceMsg.text.toLowerCase();
      const loopTitle = loop.title.toLowerCase();

      // Split title into words and check if at least one significant word exists in message
      const titleWords = loopTitle
        .split(/\s+/)
        .filter((w) => w.length > 3); // Skip small words

      const hasRelevance =
        titleWords.length === 0 ||
        titleWords.some((word) => msgText.includes(word));

      if (!hasRelevance) {
        invalid++;
        issues.push(
          `Loop "${loop.title}": title words not found in source message ` +
            `"${sourceMsg.text.slice(0, 50)}..."`
        );
        continue;
      }

      valid++;
    }

    const totalLoops = output.open_loops.length;
    const validityScore = totalLoops > 0 ? valid / totalLoops : 1;

    return {
      score: validityScore,
      metadata: {
        valid,
        invalid,
        total_loops: totalLoops,
        validity_pct: parseFloat((validityScore * 100).toFixed(1)),
        issues: issues.slice(0, 10).join("; "),
        total_issues: issues.length,
      },
    };
  },
});

/**
 * Message Coverage: How many expected loop source messages were extracted?
 */
export const sourceMessageCoverageScorer = createScorer<SourceMsgInput, undefined, undefined>({
  name: "Source Message Coverage",
  scorer: ({ output: input }) => {
    const { output, expected } = input;

    // Expected source messages (from answers)
    const expectedSourceMsgs = new Set<string>();
    for (const loop of expected.open_loops) {
      for (const msg of loop.source_msgs) {
        expectedSourceMsgs.add(msg);
      }
    }

    // Extracted source messages
    const extractedSourceMsgs = new Set(output.open_loops.map((l) => l.source_msg));

    // Calculate precision and recall
    const found = [...extractedSourceMsgs].filter((m) => expectedSourceMsgs.has(m)).length;
    const fp = extractedSourceMsgs.size - found; // false positives
    const fn = expectedSourceMsgs.size - found; // false negatives

    const precision = extractedSourceMsgs.size > 0 ? found / extractedSourceMsgs.size : 0;
    const recall = expectedSourceMsgs.size > 0 ? found / expectedSourceMsgs.size : 0;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

    const missedMsgs = [...expectedSourceMsgs]
      .filter((m) => !extractedSourceMsgs.has(m))
      .slice(0, 5);
    const extraMsgs = [...extractedSourceMsgs]
      .filter((m) => !expectedSourceMsgs.has(m))
      .slice(0, 5);

    return {
      score: f1,
      metadata: {
        found,
        fp,
        fn,
        precision: parseFloat(precision.toFixed(3)),
        recall: parseFloat(recall.toFixed(3)),
        f1: parseFloat(f1.toFixed(3)),
        expected_msgs: expectedSourceMsgs.size,
        extracted_msgs: extractedSourceMsgs.size,
        missed: missedMsgs.join("; "),
        extra: extraMsgs.join("; "),
      },
    };
  },
});
