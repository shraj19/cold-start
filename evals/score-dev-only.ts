/**
 * Score an existing output-dev.json file
 * Run with: tsx evals/score-dev-only.ts
 */

import { readFileSync, writeFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

import { readInput } from "../src/io/read.js";
import { validate } from "../src/validator/validate.js";
import { score } from "../src/validator/score.js";
import { POINTS, LABELS } from "../src/validator/constants.js";
import type { Output, Answers } from "../src/validator/types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectDir = path.join(__dirname, "..");
const devDir = path.join(projectDir, "dev");

console.log("\n📊 Dev Dataset Scoring (Score-Only)\n");
console.log("=".repeat(70));

// Load expected answers
const answers: Answers = JSON.parse(
  readFileSync(path.join(devDir, "answers/answers.json"), "utf-8")
);

// Load input for validation
const input = readInput(devDir);

// Load output from previous extraction
const output: Output = JSON.parse(
  readFileSync(path.join(projectDir, "output-dev.json"), "utf-8")
);

console.log(`\n✓ Loaded output: ${output.people.length} people, ${output.organisations.length} orgs, ${output.open_loops.length} loops`);
console.log(`✓ Expected: ${answers.people.length} people, ${answers.organisations.length} orgs, ${answers.open_loops.length} loops`);

// ============================================================
// Validate
// ============================================================

console.log("\n✔️  Validating output...");
const validation = validate(output, input.chats, input.messages);

if (!validation.valid) {
  console.log("❌ Validation errors:");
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

console.log("\n💾 Saving report...");

// Save evaluation report
const report = {
  metadata: {
    model: process.env.LLM_MODEL || "unknown",
    dataset: "dev",
    timestamp: new Date().toISOString(),
    validation_errors: validation.errors.length,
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

const reportPath = path.join(projectDir, "report-dev.json");
writeFileSync(reportPath, JSON.stringify(report, null, 2));
console.log(`✓ Report: ${reportPath}`);

console.log("\n✅ Scoring complete!");
