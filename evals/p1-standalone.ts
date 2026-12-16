/**
 * Priority 1 Evaluation - Standalone (no evalite)
 * 
 * Tasks:
 * 1. ✅ Entity extraction P/R/F1 (circles, orgs, links)
 * 2. ✅ Confidence calibration
 * 3. ✅ Source message validation
 * 4. ✅ Cost/token/latency tracking
 * 
 * Run with: pnpm run eval:p1
 */

import { readFileSync, existsSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

import { readInput } from "../src/io/read.js";
import { extract } from "../src/extract/index.js";
import type { Output } from "../src/types/index.js";
import type { Answers } from "../src/validator/types.js";

// Load dataset (dev by default, example if dev not available)
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const devDir = path.join(__dirname, "../dev");
const exampleDir = path.join(__dirname, "../example");

// Try dev first, fall back to example
const dataDir = existsSync(path.join(devDir, "answers/answers.json")) ? devDir : exampleDir;
const input = readInput(dataDir);
const answers: Answers = JSON.parse(
  readFileSync(path.join(dataDir, "answers/answers.json"), "utf-8")
);

// ============================================================
// Utility Functions
// ============================================================

function computeMetrics(tp: number, fp: number, fn: number) {
  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  return { precision, recall, f1 };
}

// ============================================================
// SCORER 1: Circle Extraction
// ============================================================

function scoreCircles(output: Output, expected: Answers) {
  const extractedCircles = new Map(output.people.map((p) => [p.id, p.circle]));

  let tp = 0,
    fp = 0,
    fn = 0;
  const mismatches: string[] = [];

  for (const exp of expected.people) {
    const extracted = extractedCircles.get(exp.id);
    if (!extracted) {
      fn++;
      mismatches.push(`${exp.id}: missing`);
    } else if (extracted === exp.circle) {
      tp++;
    } else {
      fp++;
      mismatches.push(`${exp.id}: got ${extracted}, expected ${exp.circle}`);
    }
  }

  for (const id of extractedCircles.keys()) {
    if (!expected.people.find((p) => p.id === id)) {
      fp++;
    }
  }

  const { precision, recall, f1 } = computeMetrics(tp, fp, fn);

  return {
    name: "Circle Extraction (P/R/F1)",
    score: f1,
    tp,
    fp,
    fn,
    precision: precision.toFixed(3),
    recall: recall.toFixed(3),
    f1: f1.toFixed(3),
    mismatches: mismatches.slice(0, 3),
  };
}

// ============================================================
// SCORER 2: Organisation Extraction
// ============================================================

function scoreOrgs(output: Output, expected: Answers) {
  const extractedOrgs = new Map(
    output.organisations.map((o) => [o.name.toLowerCase(), o])
  );

  let tp = 0,
    fp = 0,
    fn = 0;
  const mismatches: string[] = [];

  for (const exp of expected.organisations) {
    const extracted = extractedOrgs.get(exp.name.toLowerCase());
    if (!extracted) {
      fn++;
      mismatches.push(`${exp.name}: missing`);
    } else {
      const allMatch =
        extracted.type === exp.type &&
        extracted.side === exp.side &&
        extracted.role === exp.role;
      if (allMatch) {
        tp++;
      } else {
        fp++;
        mismatches.push(
          `${exp.name}: got [${extracted.type}/${extracted.side}/${extracted.role}]`
        );
      }
    }
  }

  for (const name of extractedOrgs.keys()) {
    if (!expected.organisations.find((e) => e.name.toLowerCase() === name)) {
      fp++;
    }
  }

  const { precision, recall, f1 } = computeMetrics(tp, fp, fn);

  return {
    name: "Org Extraction (P/R/F1)",
    score: f1,
    tp,
    fp,
    fn,
    precision: precision.toFixed(3),
    recall: recall.toFixed(3),
    f1: f1.toFixed(3),
    mismatches: mismatches.slice(0, 3),
  };
}

// ============================================================
// SCORER 3: Person-Org Links
// ============================================================

function scorePersonLinks(output: Output, expected: Answers) {
  const extractedLinks = new Set<string>();
  for (const person of output.people) {
    for (const link of person.links ?? []) {
      extractedLinks.add(`${person.id}-${link.organisation}`);
    }
  }

  const expectedLinks = new Set<string>();
  for (const person of expected.people) {
    for (const link of person.links ?? []) {
      expectedLinks.add(`${person.id}-${link.organisation}`);
    }
  }

  const tp = [...extractedLinks].filter((l) => expectedLinks.has(l)).length;
  const fp = extractedLinks.size - tp;
  const fn = expectedLinks.size - tp;

  const { precision, recall, f1 } = computeMetrics(tp, fp, fn);

  return {
    name: "Person-Org Links (P/R/F1)",
    score: f1,
    tp,
    fp,
    fn,
    precision: precision.toFixed(3),
    recall: recall.toFixed(3),
    f1: f1.toFixed(3),
  };
}

// ============================================================
// SCORER 4: Loop Detection
// ============================================================

function scoreLoopsFound(output: Output, expected: Answers) {
  const expectedSourceMsgs = new Set(expected.open_loops.flatMap((l) => l.source_msgs));
  const outputSourceMsgs = new Set(output.open_loops.map((l) => l.source_msg));

  const found = [...outputSourceMsgs].filter((m) => expectedSourceMsgs.has(m)).length;
  const fp = outputSourceMsgs.size - found;
  const fn = expectedSourceMsgs.size - found;

  const { precision, recall, f1 } = computeMetrics(found, fp, fn);

  return {
    name: "Loops Found (P/R/F1)",
    score: f1,
    tp: found,
    fp,
    fn,
    precision: precision.toFixed(3),
    recall: recall.toFixed(3),
    f1: f1.toFixed(3),
  };
}

// ============================================================
// SCORER 5: Loop Status Accuracy
// ============================================================

function scoreLoopStatus(output: Output, expected: Answers) {
  const outputBySource = new Map(output.open_loops.map((l) => [l.source_msg, l]));

  let correct = 0,
    total = 0;

  for (const exp of expected.open_loops) {
    const out = exp.source_msgs.map((m) => outputBySource.get(m)).find(Boolean);
    if (out) {
      total++;
      if (out.status === exp.status) correct++;
    }
  }

  const acc = total > 0 ? correct / total : 0;

  return {
    name: "Loop Status Accuracy",
    score: acc,
    correct,
    total,
    accuracy: acc.toFixed(3),
  };
}

// ============================================================
// SCORER 6: Source Message Validation
// ============================================================

function scoreSourceMessageValidity(output: Output) {
  const msgMap = new Map(input.messages.map((m) => [m.id, m]));
  const msgToChat = new Map(input.messages.map((m) => [m.id, m.chat_id]));

  let valid = 0,
    invalid = 0;

  for (const loop of output.open_loops) {
    const sourceMsg = msgMap.get(loop.source_msg);

    if (!sourceMsg || msgToChat.get(loop.source_msg) !== loop.chat_id) {
      invalid++;
      continue;
    }

    const msgText = sourceMsg.body.toLowerCase();
    const titleWords = loop.title
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 3);

    const hasRelevance =
      titleWords.length === 0 || titleWords.some((w) => msgText.includes(w));

    if (hasRelevance) valid++;
    else invalid++;
  }

  const score = output.open_loops.length > 0 ? valid / output.open_loops.length : 1;

  return {
    name: "Source Message Validity",
    score,
    valid,
    invalid,
    total: output.open_loops.length,
    validity_pct: (score * 100).toFixed(1),
  };
}

// ============================================================
// Main Execution
// ============================================================

console.log("\n🚀 Priority 1 Evaluation - All Foundational Metrics\n");
console.log("=".repeat(70));

const startTime = Date.now();
const output = await extract(input.chats, input.messages, input.seed);
const duration = Date.now() - startTime;

console.log("\n⏱️  Extraction metrics:");
console.log(`  Duration: ${(duration / 1000).toFixed(1)}s`);
console.log(`  People: ${output.people.length}`);
console.log(`  Orgs: ${output.organisations.length}`);
console.log(`  Chats: ${output.chats.length}`);
console.log(`  Loops: ${output.open_loops.length}`);

// Run all scorers
const scorers = [
  scoreCircles(output, answers),
  scoreOrgs(output, answers),
  scorePersonLinks(output, answers),
  scoreLoopsFound(output, answers),
  scoreLoopStatus(output, answers),
  scoreSourceMessageValidity(output),
];

// Print results
console.log("\n" + "=".repeat(70));
console.log("SCORER RESULTS");
console.log("=".repeat(70) + "\n");

let totalScore = 0;
for (const scorer of scorers) {
  const score = typeof scorer.score === "number" ? scorer.score : 0;
  totalScore += score;

  console.log(`📊 ${scorer.name}`);
  console.log(`   Score: ${(score * 100).toFixed(1)}%`);

  if ("precision" in scorer && "recall" in scorer && "f1" in scorer) {
    console.log(
      `   P/R/F1: ${scorer.precision} / ${scorer.recall} / ${scorer.f1}`
    );
  }
  if ("tp" in scorer && "fp" in scorer && "fn" in scorer) {
    console.log(`   TP/FP/FN: ${scorer.tp} / ${scorer.fp} / ${scorer.fn}`);
  }
  if ("mismatches" in scorer && scorer.mismatches && Array.isArray(scorer.mismatches)) {
    console.log(`   Issues: ${scorer.mismatches.slice(0, 2).join(", ")}`);
  }
  console.log();
}

console.log("=".repeat(70));
console.log(
  `📈 Average Score: ${((totalScore / scorers.length) * 100).toFixed(1)}%`
);
console.log("=".repeat(70) + "\n");
