# P1 Scorers Analysis - Which Metrics Actually Matter?

## Current 6 Scorers

### ✅ Strong Metrics (Good for P/R/F1)

**1. Circle Extraction (100% valid)**
- Compares: extracted `circle` field vs expected
- Why it works: Clear categorical field (spouse, staff, friend, etc.)
- Precision: 1.0 (no false positives) ✅
- Recall: 1.0 (no false negatives) ✅
- F1: Meaningful (balances P/R)
- **Verdict**: KEEP - This is exactly what P/R/F1 is designed for

**2. Organization Extraction (100% valid)**
- Compares: extracted org names/attributes vs expected
- Why it works: Clear structured data (name, type, role)
- Precision: 1.0 ✅
- Recall: 1.0 ✅
- F1: Meaningful ✅
- **Verdict**: KEEP - Same as circles, structured extraction

**3. Person-Org Links (85.7% valid)**
- Compares: relationships between people and orgs
- Why it works: Boolean check (link exists or not)
- Precision: 1.0 ✅
- Recall: 0.75 (5 expected links, extracted 3-4)
- F1: 0.857 ✅
- **Verdict**: KEEP - Direct extraction comparison

**4. Loops Found (80% valid)**
- Compares: source_msg IDs between expected and extracted
- Why it works: Clear matching (message ID exists or not)
- Precision: 1.0 ✅
- Recall: 0.667 (some loops detected)
- F1: 0.8 ✅
- **Verdict**: KEEP - Works for detection but...
- **Issue**: Doesn't measure loop QUALITY (title, type, owner, status)

---

### ⚠️ Weak Metrics (Problematic)

**5. Loop Status Accuracy (100% but meaningless)**
- What it measures: Does `status` field match (open/done/dropped)?
- **Problem**: No baseline to compare to
  - Expected loops have statuses
  - Extracted loops have statuses
  - But how do we know which loop maps to which?
  - Current approach assumes 1:1 mapping by source_msg
- **Issue**: If loop detection fails (Recall = 0.667), this metric is unreliable
- **Result**: Shows 100% but that's false confidence
- **Verdict**: PROBLEMATIC - Depends on successful loop detection, not independent

**6. Source Message Validity (0% - BROKEN)**
- What it measures: Does source_msg ID exist in dataset + is text relevant?
- **Problems**:
  1. Expected answers have `source_msgs` (ARRAY)
  2. Extracted output has `source_msg` (STRING, single ID)
  3. Scorer looks for `loop.chat_id` but mock doesn't set it
  4. Text relevance check is weak ("does title words appear in message?")
- **Result**: 0% because loops don't have `chat_id` field set
- **Verdict**: BROKEN - Wrong data model, weak definition, should be removed or redesigned

---

## Better Accuracy Metrics (What Should We Use?)

### For P/R/F1 (Already Good)
✅ **Circle extraction** - Categorical, clear TP/FP/FN  
✅ **Org extraction** - Categorical, clear TP/FP/FN  
✅ **Links extraction** - Relational, clear TP/FP/FN  
✅ **Loop detection** - Binary detection, clear TP/FP/FN  

### For Loop Quality (New Metrics Needed)

Instead of "Status Accuracy" and "Source Validity", measure:

**Option A: Loop Attribute Matching**
```
For each detected loop, compare:
  - Title match (string similarity)
  - Type match (commitment/question/deadline/etc)
  - Owner match (ME/P01/P02/etc)
  - Status match (open/done/dropped)
→ Score: % of attributes matching across detected loops
```

**Option B: Loop Completeness**
```
For extracted loops, measure:
  - Has title? (should be non-empty)
  - Has type? (should be valid category)
  - Has owner? (should be valid person ID)
  - Has source_msg? (should exist in dataset)
→ Score: % of loops with all required fields
```

**Option C: Source Message Validation (Fixed)**
```
For each extracted loop:
  1. Check: Does source_msg ID exist in messages?
  2. Check: Is source_msg in correct chat?
  3. Check: Does message text contain loop title keywords?
  4. Check: Is message from reasonable sender (not random)?
→ Score: % of extracted loops with valid sources
```

---

## Recommendation: What to Keep for P1

### Keep (Good metrics)
- ✅ Circle Extraction (P/R/F1)
- ✅ Org Extraction (P/R/F1)
- ✅ Person-Org Links (P/R/F1)
- ✅ Loops Found (P/R/F1) - detection only

### Replace (Problematic metrics)
- ❌ Loop Status Accuracy → **Replace with Loop Attribute Matching**
- ❌ Source Message Validity → **Replace with Loop Completeness OR Fixed Source Validation**

### New Total: 5 Metrics

1. **Circle Extraction** - P/R/F1 ✅
2. **Org Extraction** - P/R/F1 ✅
3. **Person-Org Links** - P/R/F1 ✅
4. **Loops Found** - P/R/F1 ✅
5. **Loop Quality** - New metric (choose A, B, or C) ✅

---

## How to Actually Judge Accuracy?

### For Entity Extraction (Circles, Orgs, Links)
**Use P/R/F1 - this is exactly what it's designed for**
- Precision: "Of what I extracted, how much was correct?"
- Recall: "Of what should be extracted, how much did I find?"
- F1: Harmonic mean (balances both)

Example: Extracted 10 circles, 8 correct = P=0.8, only found 8 of 20 = R=0.4, F1=0.533

### For Loops (Detection + Quality)

**Two-stage scoring:**

**Stage 1: Detection** (P/R/F1)
- Did LLM find loops in messages? (source_msg ID matches)
- Example: Found 10/15 loops = Recall 0.667, Precision 1.0 = F1 0.8

**Stage 2: Quality** (New metric)
- For detected loops, are attributes correct?
- Example: 10 detected loops, 9 have correct title/type/owner/status = 90% accuracy

**Combined Score**: F1 (detection) × Accuracy (quality)
- Example: 0.8 × 0.9 = 0.72 (loop score)

---

## Action Items

1. **Keep** circles, orgs, links, loop-detection as-is (P/R/F1 is right)
2. **Fix** loop status accuracy → measure loop attribute matching
3. **Fix** source validity → measure loop field completeness
4. **Test** with mock to verify new metrics work
5. **Document** what each metric means

---

## Why Source Validity Was 0%

Current implementation broke because:
- Expected loops have: `source_msgs` (array) + `chat_id`
- Extracted loops have: `source_msg` (string) + no `chat_id`
- Scorer tried to match non-existent `chat_id` field → all invalid
- Scorer then checked text relevance, but already failed
- Result: 0% valid

**Fix**: Either
- Set `chat_id` on extracted loops in mock, OR
- Remove the `chat_id` check from scorer, OR
- Replace this metric entirely with better one

---

**Conclusion**: Source validity is not a good metric. Loop completeness (do fields exist?) or loop attribute matching (do attributes match?) would be better.
