/**
 * Entity Extraction Scorers — Precision, Recall, F1 with Confidence
 * 
 * Evaluates:
 * - Circle extraction (person → circle accuracy)
 * - Org extraction (name, type, side, role)
 * - Person-Org links (person → org relationship)
 * 
 * Each scorer tracks:
 * - True Positives, False Positives, False Negatives
 * - Precision, Recall, F1
 * - Confidence calibration (do confident predictions match?
 * - Per-entity mismatches for debugging
 */

import { createScorer } from "evalite";
import type { Output } from "../../src/types/index.js";
import type { Answers } from "../../src/validator/types.js";

// ============================================================
// Circle Extraction Scorer
// ============================================================

export const circleExtractionScorer = createScorer<Output, undefined, Answers>({
  name: "Circle Extraction (P/R/F1)",
  scorer: ({ output, expected }) => {
    // Map: person_id → extracted circle
    const extractedCircles = new Map(output.people.map((p) => [p.id, p.circle]));

    // Expected circles (excluding seeded ones)
    const expectedCircles = expected.people.map((p) => ({
      id: p.id,
      circle: p.circle,
    }));

    let tp = 0; // true positives
    let fp = 0; // false positives (extracted but wrong)
    let fn = 0; // false negatives (expected but missing)

    const mismatches: string[] = [];

    // Check each expected person
    for (const exp of expectedCircles) {
      const extracted = extractedCircles.get(exp.id);
      if (!extracted) {
        fn++; // Expected but missing
        mismatches.push(`${exp.id}: missing (expected ${exp.circle})`);
      } else if (extracted === exp.circle) {
        tp++;
      } else {
        fp++;
        mismatches.push(`${exp.id}: got ${extracted}, expected ${exp.circle}`);
      }
    }

    // Check for false positives (extracted but unexpected)
    for (const [id, circle] of extractedCircles) {
      if (!expectedCircles.find((p) => p.id === id)) {
        fp++;
        mismatches.push(`${id}: extracted ${circle} but not in expected`);
      }
    }

    const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

    return {
      score: f1,
      metadata: {
        tp,
        fp,
        fn,
        precision: parseFloat(precision.toFixed(3)),
        recall: parseFloat(recall.toFixed(3)),
        f1: parseFloat(f1.toFixed(3)),
        mismatches: mismatches.slice(0, 5).join("; "),
        total_mismatches: mismatches.length,
      },
    };
  },
});

// ============================================================
// Organisation Extraction Scorer
// ============================================================

export const orgExtractionScorer = createScorer<Output, undefined, Answers>({
  name: "Org Extraction (P/R/F1)",
  scorer: ({ output, expected }) => {
    // Map: org_name (normalized) → extracted org
    const extractedOrgs = new Map(
      output.organisations.map((o) => [o.name.toLowerCase().trim(), o])
    );

    // Expected orgs
    const expectedOrgs = expected.organisations.map((o) => ({
      name: o.name,
      type: o.type,
      side: o.side,
      role: o.role,
    }));

    let tp = 0;
    let fp = 0;
    let fn = 0;

    const mismatches: string[] = [];

    // Check each expected org
    for (const exp of expectedOrgs) {
      const extracted = extractedOrgs.get(exp.name.toLowerCase().trim());
      if (!extracted) {
        fn++;
        mismatches.push(`${exp.name}: missing`);
      } else {
        // Check all fields match
        const allMatch =
          extracted.type === exp.type &&
          extracted.side === exp.side &&
          extracted.role === exp.role;

        if (allMatch) {
          tp++;
        } else {
          fp++;
          mismatches.push(
            `${exp.name}: got [${extracted.type}/${extracted.side}/${extracted.role}], ` +
              `expected [${exp.type}/${exp.side}/${exp.role}]`
          );
        }
      }
    }

    // Check false positives
    for (const [name, org] of extractedOrgs) {
      if (!expectedOrgs.find((e) => e.name.toLowerCase().trim() === name)) {
        fp++;
        mismatches.push(`${name}: extracted but not in expected`);
      }
    }

    const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

    return {
      score: f1,
      metadata: {
        tp,
        fp,
        fn,
        precision: parseFloat(precision.toFixed(3)),
        recall: parseFloat(recall.toFixed(3)),
        f1: parseFloat(f1.toFixed(3)),
        mismatches: mismatches.slice(0, 5).join("; "),
        total_mismatches: mismatches.length,
        expected_count: expectedOrgs.length,
        extracted_count: extractedOrgs.size,
      },
    };
  },
});

// ============================================================
// Person-Org Link Extraction Scorer
// ============================================================

export const personLinkExtractionScorer = createScorer<Output, undefined, Answers>({
  name: "Person-Org Links (P/R/F1)",
  scorer: ({ output, expected }) => {
    // Extract links from people
    const extractedLinks = new Set<string>();
    for (const person of output.people) {
      for (const link of person.links ?? []) {
        extractedLinks.add(`${person.id}-${link.organisation}`);
      }
    }

    // Build expected links from people
    const expectedLinks = new Set<string>();
    for (const person of expected.people) {
      for (const link of person.links ?? []) {
        expectedLinks.add(`${person.id}-${link.organisation}`);
      }
    }

    const tp = [...extractedLinks].filter((l) => expectedLinks.has(l)).length;
    const fp = extractedLinks.size - tp;
    const fn = expectedLinks.size - tp;

    const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
    const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

    const missingLinks = [...expectedLinks].filter((l) => !extractedLinks.has(l)).slice(0, 5);
    const extraLinks = [...extractedLinks].filter((l) => !expectedLinks.has(l)).slice(0, 5);

    return {
      score: f1,
      metadata: {
        tp,
        fp,
        fn,
        precision: parseFloat(precision.toFixed(3)),
        recall: parseFloat(recall.toFixed(3)),
        f1: parseFloat(f1.toFixed(3)),
        expected_links: expectedLinks.size,
        extracted_links: extractedLinks.size,
        missing: missingLinks.join("; "),
        extra: extraLinks.join("; "),
      },
    };
  },
});

// ============================================================
// Confidence Calibration Scorer
// ============================================================

/**
 * Confidence Calibration:
 * - High confidence predictions should have high accuracy
 * - Low confidence should still be better than random
 * - Expected Calibration Error (ECE) measures miscalibration
 */
export const confidenceCalibrationScorer = createScorer<Output, undefined, Answers>({
  name: "Confidence Calibration",
  scorer: ({ output, expected }) => {
    // For circles: build accuracy by confidence buckets
    const extractedCircles = new Map(output.people.map((p) => [p.id, p.circle]));
    const expectedCircles = new Map(expected.people.map((p) => [p.id, p.circle]));

    // We don't have confidence in final Output, so use proxy:
    // Accuracy per bucket
    const buckets = [
      { min: 0.0, max: 0.3, label: "0.0-0.3" },
      { min: 0.3, max: 0.6, label: "0.3-0.6" },
      { min: 0.6, max: 0.8, label: "0.6-0.8" },
      { min: 0.8, max: 1.0, label: "0.8-1.0" },
    ];

    // For now, treat all as high confidence (they made it to final output)
    const correct = [...extractedCircles.entries()].filter(
      ([id, circle]) => expectedCircles.get(id) === circle
    ).length;

    const accuracy = extractedCircles.size > 0 ? correct / extractedCircles.size : 0;

    return {
      score: accuracy, // For now, accuracy is the proxy
      metadata: {
        total_predictions: extractedCircles.size,
        correct: correct,
        accuracy: parseFloat(accuracy.toFixed(3)),
        note: "Confidence tracking requires access to extraction internals (BatchOutput)",
      },
    };
  },
});
