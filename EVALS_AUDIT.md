# Evals Audit Report — Cold Start Challenge

**Date:** 2026-11-12  
**Status:** Current evaluation structure exists but incomplete

---

## 1. Current Structure

### Files
- `evals/main.ts` — Entry point using `evalite/runner`
- `evals/cold-start.eval.ts` — Main evalite benchmark with 5 deterministic scorers
- `evals/score-dev.ts` — Standalone dev set scoring script
- `evals/run-verbose.ts` — Verbose eval on example dataset

### Datasets Used
- **Example:** `example/` (small reference set)
- **Dev:** `dev/` (4502 messages, 138 chats)
- **Hidden:** Not available during development

---

## 2. Current Evaluation Coverage

### ✅ Implemented Scorers

| Scorer | Metric | Type | Precision | Recall | F1 |
|--------|--------|------|-----------|--------|-----|
| **Circles** | Circle assignment accuracy | Deterministic | ❌ | ❌ | ❌ |
| **Chats** | Chat → person/org assignment | Deterministic | ❌ | ❌ | ❌ |
| **Loops Found** | Source msg presence | Deterministic | ✅ | ✅ | ✅ |
| **Loops Status** | open/done/dropped accuracy | Deterministic | ❌ | ❌ | ❌ |
| **Help Action** | Help field accuracy | Deterministic | ❌ | ❌ | ❌ |

### ❌ Missing Items from Task

1. **Entity Extraction Precision/Recall/F1**
   - Circles: scores accuracy only, no P/R/F1
   - Orgs: NO evaluation at all
   - People: NO extraction-level evaluation
   - Need: proper P/R/F1 for each entity type

2. **Chat Extraction Evaluation**
   - Basic assignment check exists
   - Missing: chat type accuracy (1-to-1 vs group)
   - Missing: chat participant extraction
   - Missing: chat metadata (topic, context) evaluation

3. **Open-Loop Extraction**
   - Detection (found/not found) works via F1
   - Missing: loop description quality
   - Missing: title/summary extraction accuracy
   - Missing: factual claim extraction from loops

4. **Source-Message Attribution**
   - Only checks if `source_msg` matches
   - Missing: validation that source_msg text actually contains the loop
   - Missing: message context window accuracy
   - Missing: multi-message loop linking

5. **Model Comparison**
   - NO multi-model evaluation infrastructure
   - Currently only tests with one model at a time
   - Need: parameterized model selection
   - Need: parallel evaluation setup

6. **Cost/Token/Latency Tracking**
   - NO cost tracking implemented
   - NO token usage logging
   - NO latency measurement
   - Need: metrics collection wrapper

7. **Baseline Storage & Regression Testing**
   - NO baseline file storage
   - NO regression detection
   - NO historical comparison
   - Need: results versioning

---

## 3. Code Quality Assessment

### Strengths
✅ Uses evalite framework (good for reproducibility)
✅ Separates deterministic vs LLM-judged evals (future-ready)
✅ Has working scorer pattern for extensibility
✅ Tracks mismatches with metadata
✅ Score-dev.ts useful for quick spot-checks

### Weaknesses
❌ No configuration for different models
❌ No cost/latency collection
❌ No baseline versioning
❌ No command-line options (run-once-and-exit)
❌ Doesn't evaluate entity extraction quality separately
❌ Orgs completely missing from evaluation
❌ No aggregation of scores for final submission

---

## 4. Data Flow Issues

**Current:**
```
example/ → extract() → output.json → manual scorer
dev/ → extract() → (no auto-eval)
```

**What's missing:**
- Parameterized dataset selection
- Automated baseline storage
- Cost/timing instrumentation around extract()
- Multi-model eval harness

---

## 5. Task Breakdown: What's Needed

### Priority 1: Foundational (Blockers)
- [ ] Add P/R/F1 to all entity types (circles, orgs, people)
- [ ] Add org evaluation (currently missing entirely)
- [ ] Add source-message validation (verify msg text contains loop)
- [ ] Add cost/token/latency wrapper around extract()

### Priority 2: Completeness
- [ ] Multi-model evaluation harness (switch models via env)
- [ ] Baseline storage (save results to `evals/baselines/<model>/<timestamp>.json`)
- [ ] Regression detection (compare vs previous baseline)
- [ ] Chat type evaluation (1-to-1 vs group classification)

### Priority 3: Polish
- [ ] CLI options for `--model`, `--dataset`, `--save-baseline`
- [ ] HTML report generation
- [ ] Comparative table (this model vs baseline vs best)

---

## 6. File Organization Recommendation

```
evals/
  main.ts                  (entry point)
  scorers/
    circles.ts            (entity P/R/F1)
    orgs.ts               (entity P/R/F1)
    people.ts             (entity P/R/F1)
    chats.ts              (chat assignment + type)
    loops.ts              (found, status, help, description)
    source-msg.ts         (attribution validation)
  compare.ts              (multi-model eval harness)
  baselines/
    deepseek-v4.1/
      2026-11-12.json
      2026-11-11.json
    ernie-5.5/
      2026-11-12.json
  results/
    latest-report.html
    comparison.txt
```

---

## 7. Next Steps (Priority Order)

1. **Create `scorers/orgs.ts`** — Add org extraction P/R/F1 (currently 0% coverage)
2. **Extend `circles.ts`** — Add proper P/R/F1 (not just accuracy)
3. **Create `source-msg.ts`** — Validate loop source_msg text
4. **Add cost wrapper** — Track tokens, time, cost around extract()
5. **Create `compare.ts`** — Multi-model harness + baseline storage
6. **Hook into main.ts** — Make it configurable, not `run-once-and-exit`

---

## 8. Current Test Run

```bash
pnpm run eval   # Runs evals/main.ts with evalite
```

**Result:** Runs cold-start.eval.ts on example dataset
- Example is very small (perfect for iteration)
- Dev set scoring exists but separate (manual run via score-dev.ts)
- No automated dev set evaluation
- No baseline comparison

---

## Summary

**Coverage: ~40% of task requirements**
- Entity extraction: Partial (circles only, no P/R/F1, orgs missing)
- Chat evaluation: Partial (assignment only)
- Loops: Partial (found/status work, source validation missing)
- Multi-model: 0% (single model only)
- Cost tracking: 0%
- Baseline storage: 0%

**To complete the task, need to add ~60% more evaluation logic.**

Recommend starting with org evaluation (currently absent) and proper P/R/F1 metrics.
