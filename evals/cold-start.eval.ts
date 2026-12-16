// Cold Start extraction eval using evalite
// Tests extraction accuracy with deterministic scorers

import { evalite } from "evalite";
import { readFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

import { readInput } from "../src/io/read.js";
import { extract } from "../src/extract/index.js";
import type { Output } from "../src/types/index.js";
import type { Answers, AnswerLoop } from "../src/validator/types.js";

// Load example dataset
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const exampleDir = path.join(__dirname, "../example");
const input = readInput(exampleDir);
const answers: Answers = JSON.parse(
  readFileSync(path.join(exampleDir, "answers/answers.json"), "utf-8")
);

// ============================================================
// Scorer helpers (plain functions, typed correctly)
// ============================================================

function circlesScore(output: Output, expected: Answers): number {
  const seededCircles = new Set(Object.keys(input.seed.circles ?? {}));
  const outMap = new Map(output.people.map((p) => [p.id, p.circle]));
  const scoredPeople = expected.people.filter((p) => !seededCircles.has(p.id));
  if (scoredPeople.length === 0) return 1;
  const correct = scoredPeople.filter((p) => outMap.get(p.id) === p.circle).length;
  return correct / scoredPeople.length;
}

function chatsScore(output: Output, expected: Answers): number {
  const outMap = new Map(output.chats.map((c) => [c.chat_id, c]));
  let correct = 0;

  for (const c of expected.chats) {
    const mine = outMap.get(c.chat_id);
    if (!mine) continue;
    if (c.person !== undefined) {
      if (mine.person === c.person) correct++;
    } else if (c.organisation !== undefined) {
      if (mine.organisation) correct++;
    }
  }

  return expected.chats.length > 0 ? correct / expected.chats.length : 0;
}

function loopsFoundF1(output: Output, expected: Answers): number {
  const expectedMsgs = new Set(expected.open_loops.flatMap((l: AnswerLoop) => l.source_msgs));
  const outputMsgs = new Set(output.open_loops.map((l) => l.source_msg));
  const found = [...outputMsgs].filter((m) => expectedMsgs.has(m)).length;
  const precision = outputMsgs.size > 0 ? found / outputMsgs.size : 0;
  const recall = expectedMsgs.size > 0 ? found / expectedMsgs.size : 0;
  return precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
}

function loopsStatusScore(output: Output, expected: Answers): number {
  const outputBySource = new Map(output.open_loops.map((l) => [l.source_msg, l]));
  let correct = 0, total = 0;
  for (const exp of expected.open_loops) {
    const out = exp.source_msgs.map((m: string) => outputBySource.get(m)).find(Boolean);
    if (out) {
      total++;
      if (out.status === exp.status) correct++;
    }
  }
  return total > 0 ? correct / total : 0;
}

function helpActionScore(output: Output, expected: Answers): number {
  const expectedLoops = expected.open_loops.filter(
    (l: AnswerLoop) => l.status === "open" && l.help
  );
  if (expectedLoops.length === 0) return 1;

  const outputBySource = new Map(output.open_loops.map((l) => [l.source_msg, l]));
  let correct = 0, total = 0;

  for (const exp of expectedLoops) {
    const out = exp.source_msgs.map((m: string) => outputBySource.get(m)).find(Boolean);
    if (out && out.status === "open") {
      total++;
      if ((out.help?.action ?? "none") === exp.help) correct++;
    }
  }
  return total > 0 ? correct / total : 0;
}

// ============================================================
// Main Eval
// ============================================================

evalite("Cold Start Extraction", {
  data: async () => [
    {
      input: { chats: input.chats, messages: input.messages, seed: input.seed },
      expected: answers,
    },
  ],
  task: async (inputData) => {
    return await extract(inputData.chats, inputData.messages, inputData.seed);
  },
  scorers: [
    {
      name: "Circles Accuracy",
      scorer: ({ output, expected }) => {
        if (!output || !expected) return 0;
        return circlesScore(output, expected);
      },
    },
    {
      name: "Chats Assignment",
      scorer: ({ output, expected }) => {
        if (!output || !expected) return 0;
        return chatsScore(output, expected);
      },
    },
    {
      name: "Loops Found (F1)",
      scorer: ({ output, expected }) => {
        if (!output || !expected) return 0;
        return loopsFoundF1(output, expected);
      },
    },
    {
      name: "Loops Status",
      scorer: ({ output, expected }) => {
        if (!output || !expected) return 0;
        return loopsStatusScore(output, expected);
      },
    },
    {
      name: "Help Action",
      scorer: ({ output, expected }) => {
        if (!output || !expected) return 0;
        return helpActionScore(output, expected);
      },
    },
  ],
});
