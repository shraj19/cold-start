/**
 * Priority 1 Evaluation — All Foundational Metrics
 * 
 * Tasks:
 * 1. ✅ Entity extraction P/R/F1 (circles, orgs, links)
 * 2. ✅ Confidence calibration
 * 3. ✅ Source message validation
 * 4. ✅ Cost/token/latency tracking
 * 
 * Run with: pnpm run eval:p1
 */

import { evalite } from "evalite";
import { createScorer } from "evalite";
import { readFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

import { readInput } from "../src/io/read.js";
import { extract } from "../src/extract/index.js";
import type { Output } from "../src/types/index.js";
import type { Answers } from "../src/validator/types.js";

import {
  circleExtractionScorer,
  orgExtractionScorer,
  personLinkExtractionScorer,
  confidenceCalibrationScorer,
  sourceMessageValidationScorer,
  sourceMessageCoverageScorer,
  formatMetricsReport,
  captureMetrics,
} from "./scorers/index.js";

// Load example dataset
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const exampleDir = path.join(__dirname, "../example");
const input = readInput(exampleDir);
const answers: Answers = JSON.parse(
  readFileSync(path.join(exampleDir, "answers/answers.json"), "utf-8")
);

// ============================================================
// Existing Scorers (from cold-start.eval.ts)
// ============================================================

const loopsFoundScorer = createScorer<Output, undefined, Answers>({
  name: "Loops Found (by source_msg)",
  scorer: ({ output, expected }) => {
    const expectedSourceMsgs = new Set(expected.open_loops.flatMap((l) => l.source_msgs));
    const outputSourceMsgs = new Set(output.open_loops.map((l) => l.source_msg));

    const found = [...outputSourceMsgs].filter((m) => expectedSourceMsgs.has(m)).length;
    const missing = [...expectedSourceMsgs].filter((m) => !outputSourceMsgs.has(m));
    const extra = [...outputSourceMsgs].filter((m) => !expectedSourceMsgs.has(m));

    const precision = outputSourceMsgs.size > 0 ? found / outputSourceMsgs.size : 0;
    const recall = expectedSourceMsgs.size > 0 ? found / expectedSourceMsgs.size : 0;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

    return {
      score: f1,
      metadata: {
        found,
        fp: extra.length,
        fn: missing.length,
        precision: parseFloat(precision.toFixed(3)),
        recall: parseFloat(recall.toFixed(3)),
        f1: parseFloat(f1.toFixed(3)),
      },
    };
  },
});

const loopsStatusScorer = createScorer<Output, undefined, Answers>({
  name: "Loops Status Accuracy",
  scorer: ({ output, expected }) => {
    const outputBySource = new Map(output.open_loops.map((l) => [l.source_msg, l]));

    let correct = 0;
    let total = 0;

    for (const exp of expected.open_loops) {
      const out = exp.source_msgs.map((m) => outputBySource.get(m)).find(Boolean);
      if (out) {
        total++;
        if (out.status === exp.status) correct++;
      }
    }

    const score = total > 0 ? correct / total : 0;

    return {
      score,
      metadata: {
        correct,
        total,
        accuracy: parseFloat((score * 100).toFixed(1)),
      },
    };
  },
});

// ============================================================
// Source Message Validation with Input Data
// ============================================================

const sourceValidationScorerWithData = createScorer<Output, undefined, Answers>({
  name: "Source Message Validity",
  scorer: ({ output, expected }) => {
    // Map message_id → message
    const msgMap = new Map(input.messages.map((m) => [m.id, m]));
    const msgToChat = new Map(input.messages.map((m) => [m.id, m.chat_id]));

    let valid = 0;
    let invalid = 0;

    for (const loop of output.open_loops) {
      const sourceMsg = msgMap.get(loop.source_msg);

      if (!sourceMsg || msgToChat.get(loop.source_msg) !== loop.chat_id) {
        invalid++;
        continue;
      }

      // Check relevance (simple: title words in message)
      const msgText = sourceMsg.text.toLowerCase();
      const titleWords = loop.title.toLowerCase().split(/\s+/).filter((w) => w.length > 3);

      const hasRelevance = titleWords.length === 0 || titleWords.some((w) => msgText.includes(w));
      if (hasRelevance) valid++;
      else invalid++;
    }

    const score = output.open_loops.length > 0 ? valid / output.open_loops.length : 1;

    return {
      score,
      metadata: {
        valid,
        invalid,
        total: output.open_loops.length,
        validity_pct: parseFloat((score * 100).toFixed(1)),
      },
    };
  },
});

// ============================================================
// Cost/Latency Scorer
// ============================================================

const metricsScorer = createScorer<Output, undefined, Answers>({
  name: "Metrics (Latency/Cost)",
  scorer: ({ output }) => {
    const metrics = captureMetrics(output, process.env.LLM_MODEL ?? "unknown");

    return {
      score: 1, // Metrics don't have a score, just info
      metadata: {
        model: metrics.model,
        duration_seconds: (metrics.durationMs / 1000).toFixed(1),
        tokens: metrics.totalTokens,
        cost_usd: metrics.costUSD.toFixed(4),
        cost_per_entity: metrics.costPerEntity.toFixed(6),
        cost_per_loop: metrics.costPerLoop.toFixed(6),
      },
    };
  },
});

// ============================================================
// Main Eval
// ============================================================

console.log("🚀 Priority 1 Evaluation - All Foundational Metrics\n");

evalite("P1: Foundational Metrics", {
  data: () => [
    {
      input: { chats: input.chats, messages: input.messages, seed: input.seed },
      expected: answers,
    },
  ],
  task: async (inputData) => {
    const startTime = Date.now();
    const output = await extract(inputData.chats, inputData.messages, inputData.seed);
    const duration = Date.now() - startTime;

    // Record metrics for the scorer
    console.error(
      `\n⏱️  Extraction took ${(duration / 1000).toFixed(1)}s for ${output.people.length} people, ` +
        `${output.organisations.length} orgs, ${output.open_loops.length} loops\n`
    );

    return output;
  },
  scorers: [
    // Entity extraction with P/R/F1
    circleExtractionScorer,
    orgExtractionScorer,
    personLinkExtractionScorer,

    // Loops
    loopsFoundScorer,
    loopsStatusScorer,
    sourceValidationScorerWithData,

    // Confidence
    confidenceCalibrationScorer,

    // Metrics
    metricsScorer,
  ],
});
