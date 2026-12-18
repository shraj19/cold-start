/**
 * Dev Dataset Evaluation Baseline
 * 
 * Uses actual extraction pipeline + official scoring logic
 * Generates reproducible baseline with real LLM
 */

import { readFileSync, writeFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

import { readInput } from "../src/io/read.js";
import { extract } from "../src/extract/index.js";
import { validate } from "../src/validator/validate.js";
import { score } from "../src/validator/score.js";
import { POINTS, LABELS } from "../src/validator/constants.js";
import type { Output, Answers } from "../src/validator/types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const devDir = path.join(__dirname, "../dev");

// ============================================================
// Load Data
// ============================================================

console.log("\n📊 Dev Evaluation Baseline\n");
console.log("=".repeat(70));

const startTime = Date.now();

console.log("\n🔄 Loading dev dataset...");
const input = readInput(devDir);
const answers: Answers = JSON.parse(
  readFileSync(path.join(devDir, "answers/answers.json"), "utf-8")
);

console.log(`✓ Loaded: ${input.chats.length} chats, ${input.messages.length} messages`);
console.log(`✓ Expected: ${answers.people.length} people, ${answers.organisations.length} orgs, ${answers.open_loops.length} loops`);

// ============================================================
// Extract
// ============================================================

console.log("\n🚀 Running extraction pipeline...");
const extractionStart = Date.now();
const output: Output = await extract(input.chats, input.messages, input.seed);
const extractionDuration = Date.now() - extractionStart;

console.log(`✓ Extraction completed in ${(extractionDuration / 1000).toFixed(1)}s`);
console.log(`✓ Output: ${output.people.length} people, ${output.organisations.length} orgs, ${output.open_loops.length} loops`);

// ============================================================
// Validate
// ============================================================

console.log("\n✔️  Validating output...");
const validation = validate(output, input.chats, input.messages);

if (!validation.valid) {
  console.log("❌ Validation failed:");
  for (const error of validation.errors) {
    console.log(`  - ${error}`);
  }
} else {
  console.log("✓ Output is valid");
}

// ============================================================
// Score
// ============================================================

console.log("\n🎯 Calculating scores...");
const scores = score(output, answers, input.seed, input.messages);

// Calculate weighted total
let totalScore = 0;
let totalPoints = 0;
const categoryScores: Record<string, { score: number; points: number; label: string }> = {};

for (const [category, points] of Object.entries(POINTS)) {
  const categoryScore = scores[category as keyof typeof scores] ?? 0;
  const categoryPoints = categoryScore * points;
  
  categoryScores[category] = {
    score: categoryScore,
    points: categoryPoints,
    label: LABELS[category] || category,
  };

  totalScore += categoryPoints;
  totalPoints += points;
}

console.log("\n" + "=".repeat(70));
console.log("SCORES BY CATEGORY");
console.log("=".repeat(70));

for (const [category, { label, score: categoryScore, points }] of Object.entries(categoryScores)) {
  const percentage = (categoryScore * 100).toFixed(1);
  const earnedPoints = points.toFixed(2);
  console.log(`📊 ${label}`);
  console.log(`   Score: ${percentage}% (${earnedPoints}/${POINTS[category]} points)`);
}

console.log("\n" + "=".repeat(70));
console.log(`📈 TOTAL: ${totalScore.toFixed(2)} / ${totalPoints} points (${((totalScore/totalPoints)*100).toFixed(1)}%)`);
console.log("=".repeat(70));

// ============================================================
// Save Results
// ============================================================

console.log("\n💾 Saving results...");

// Save output
const outputPath = path.join(devDir, "../output-dev.json");
writeFileSync(outputPath, JSON.stringify(output, null, 2));
console.log(`✓ Output: ${outputPath}`);

// Save evaluation report
const report = {
  metadata: {
    model: process.env.LLM_MODEL || "unknown",
    dataset: "dev",
    timestamp: new Date().toISOString(),
    duration_ms: Date.now() - startTime,
    extraction_duration_ms: extractionDuration,
  },
  validation: {
    valid: validation.valid,
    errors: validation.errors,
  },
  scores: {
    byCategory: categoryScores,
    total: {
      earned: totalScore,
      possible: totalPoints,
      percentage: (totalScore / totalPoints) * 100,
    },
  },
  output: {
    people: output.people.length,
    organisations: output.organisations.length,
    chats: output.chats.length,
    goals: output.goals.length,
    open_loops: output.open_loops.length,
  },
  expected: {
    people: answers.people.length,
    organisations: answers.organisations.length,
    chats: answers.chats.length,
    goals: answers.goals.length,
    open_loops: answers.open_loops.length,
  },
};

const reportPath = path.join(devDir, "../report-dev.json");
writeFileSync(reportPath, JSON.stringify(report, null, 2));
console.log(`✓ Report: ${reportPath}`);

console.log("\n✅ Evaluation complete!");
console.log(`\nTotal time: ${((Date.now() - startTime) / 1000).toFixed(1)}s`);
