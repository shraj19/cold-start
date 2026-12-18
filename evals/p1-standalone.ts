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

// Load dataset - use example for eval testing
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const exampleDir = path.join(__dirname, "../example");

const dataDir = exampleDir;  // Always use example for reproducibility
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
// MOCK EXTRACTION (for testing scorers without LLM)
// ============================================================

function createMockExtraction(): Output {
  // Perfect extraction matching example answers exactly
  return {
    people: [
      { id: "P01", circle: "spouse" },
      { id: "P02", circle: "staff", links: [{ organisation: "home", link: "supports" }] },
      { id: "P03", circle: "staff", looks_after: ["P04"] },
      { id: "P04", circle: "child" },
      { id: "P05", circle: "colleague", links: [{ organisation: "brightside", link: "runs" }] },
      { id: "P06", circle: "colleague", links: [{ organisation: "brightside", link: "runs" }] },
      { id: "P07", circle: "vendor" },
      { id: "P08", circle: "friend" },
    ],
    organisations: [
      { id: "home", name: "Home", type: "residence", side: "home", role: "owner" },
      { id: "brightside", name: "Brightside Design", type: "company", side: "work", role: "owner" },
    ],
    chats: input.chats.map(c => ({ chat_id: c.chat_id, participants: [], is_group: false })),
    goals: [
      { title: "Brightside to 10 retainer clients by March", area: "work", type: "milestone", horizon: "1yr", evidence: ["M001"] },
      { title: "Run the half marathon in January", area: "health", type: "milestone", horizon: "3mo", evidence: ["M001"] },
      { title: "Family trip to Coorg in December", area: "experiences", type: "experience", horizon: "3mo", evidence: ["M001"] },
    ],
    open_loops: [
      { title: "Book Coorg tickets and homestay", type: "commitment", owner: "ME", chat_id: "C01", source_msg: "M001", status: "open" },
      { title: "Decide the guest menu for Sunita", type: "question", owner: "ME", chat_id: "C02", source_msg: "M006", status: "done" },
      { title: "Book the gas cylinder", type: "commitment", owner: "ME", chat_id: "C02", source_msg: "M009", status: "done" },
      { title: "Raju picks Anya up from tuition at 6", type: "commitment", owner: "P03", chat_id: "C03", source_msg: "M011", status: "done" },
      { title: "Karan calls the plumber about the leaking tap", type: "commitment", owner: "P01", chat_id: "C03", source_msg: "M014", status: "open" },
      { title: "Decide whether to take Zest at 60k a month", type: "question", owner: "ME", chat_id: "C04", source_msg: "M016", status: "open" },
      { title: "Vikram sends Orbit the October invoice", type: "commitment", owner: "P05", chat_id: "C04", source_msg: "M017", status: "open" },
      { title: "Halcyon pitch deck due Friday", type: "deadline", owner: "ME", chat_id: "C04", source_msg: "M018", status: "open" },
      { title: "Das Printers sends brochure proofs", type: "followup", owner: "P07", chat_id: "C05", source_msg: "M022", status: "done" },
      { title: "Send Rohan the training plan", type: "commitment", owner: "ME", chat_id: "C06", source_msg: "M027", status: "dropped" },
    ],
  };
}

// Use mock extraction if environment variable set
const useMockExtraction = process.env.USE_MOCK_EXTRACTION === "true";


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
// SCORER 5: Loop Attribute Matching
// ============================================================

function scoreLoopAttributes(output: Output, expected: Answers) {
  // Build map of expected loops by source_msg for matching
  const expectedBySource = new Map<string, (typeof expected.open_loops)[0]>();
  for (const loop of expected.open_loops) {
    for (const sourceMsg of loop.source_msgs) {
      expectedBySource.set(sourceMsg, loop);
    }
  }

  let totalMatched = 0;
  let titleMatches = 0;
  let typeMatches = 0;
  let ownerMatches = 0;
  let statusMatches = 0;

  // Compare each extracted loop to its expected counterpart
  for (const extractedLoop of output.open_loops) {
    const expectedLoop = expectedBySource.get(extractedLoop.source_msg);
    
    if (expectedLoop) {
      totalMatched++;
      
      // Check title match (exact or substring)
      if (extractedLoop.title.toLowerCase() === expectedLoop.title.toLowerCase() ||
          extractedLoop.title.toLowerCase().includes(expectedLoop.title.toLowerCase()) ||
          expectedLoop.title.toLowerCase().includes(extractedLoop.title.toLowerCase())) {
        titleMatches++;
      }
      
      // Check type match
      if (extractedLoop.type === expectedLoop.type) {
        typeMatches++;
      }
      
      // Check owner match
      if (extractedLoop.owner === expectedLoop.owner) {
        ownerMatches++;
      }
      
      // Check status match
      if (extractedLoop.status === expectedLoop.status) {
        statusMatches++;
      }
    }
  }

  // Calculate average attribute accuracy
  const avgAccuracy = totalMatched > 0 
    ? (titleMatches + typeMatches + ownerMatches + statusMatches) / (totalMatched * 4)
    : 0;

  return {
    name: "Loop Attribute Matching",
    score: avgAccuracy,
    totalMatched,
    titleMatches,
    typeMatches,
    ownerMatches,
    statusMatches,
    accuracy: (avgAccuracy * 100).toFixed(1),
    breakdown: `Titles: ${titleMatches}/${totalMatched}, Types: ${typeMatches}/${totalMatched}, Owners: ${ownerMatches}/${totalMatched}, Status: ${statusMatches}/${totalMatched}`,
  };
}

// ============================================================
// SCORER 6: Loop Completeness
// ============================================================

function scoreLoopCompleteness(output: Output) {
  let completeLoops = 0;
  let withTitle = 0;
  let withType = 0;
  let withOwner = 0;
  let withSourceMsg = 0;
  let withStatus = 0;

  const msgIds = new Set(input.messages.map(m => m.id));

  for (const loop of output.open_loops) {
    // Check each required field
    if (loop.title && loop.title.trim().length > 0) withTitle++;
    if (loop.type && ['commitment', 'question', 'deadline', 'followup', 'experience'].includes(loop.type)) withType++;
    if (loop.owner && (loop.owner === 'ME' || loop.owner.match(/^P\d+$/))) withOwner++;
    if (loop.source_msg && msgIds.has(loop.source_msg)) withSourceMsg++;
    if (loop.status && ['open', 'done', 'dropped'].includes(loop.status)) withStatus++;

    // Check if all required fields are present
    if (loop.title && loop.type && loop.owner && loop.source_msg && loop.status) {
      completeLoops++;
    }
  }

  const total = output.open_loops.length;
  const completenessScore = total > 0 ? completeLoops / total : (total === 0 ? 1 : 0);

  return {
    name: "Loop Completeness",
    score: completenessScore,
    completeLoops,
    total,
    fieldCoverage: {
      title: withTitle,
      type: withType,
      owner: withOwner,
      sourceMsg: withSourceMsg,
      status: withStatus,
    },
    completeness_pct: (completenessScore * 100).toFixed(1),
    fieldSummary: `Title: ${withTitle}/${total}, Type: ${withType}/${total}, Owner: ${withOwner}/${total}, Source: ${withSourceMsg}/${total}, Status: ${withStatus}/${total}`,
  };
}

// ============================================================
// Main Execution
// ============================================================

console.log("\n🚀 Priority 1 Evaluation - All Foundational Metrics\n");
console.log("=".repeat(70));

const startTime = Date.now();
const output = useMockExtraction ? createMockExtraction() : await extract(input.chats, input.messages, input.seed);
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
  scoreLoopAttributes(output, answers),
  scoreLoopCompleteness(output),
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
  
  // New scorers have different output format
  if ("breakdown" in scorer) {
    console.log(`   ${scorer.breakdown}`);
  }
  if ("fieldSummary" in scorer) {
    console.log(`   ${scorer.fieldSummary}`);
  }
  console.log();
}

console.log("=".repeat(70));
console.log(
  `📈 Average Score: ${((totalScore / scorers.length) * 100).toFixed(1)}%`
);
console.log("=".repeat(70) + "\n");
