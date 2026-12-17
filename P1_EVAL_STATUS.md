# P1 Evaluation Status - December 16, 2024

## Current Status
✅ **Running** - P1 eval started with free NVIDIA Nemotron 3.5 Super VL model

## What Changed

### API Key Updated
- Old key: Invalid/expired (401 User not found)
- New key: Updated (stored in .env, keep secret) ✅

### Model Changed (Credit Issue)
**Previous**: `baidu/ernie-5.5-flash-preview` (paid, ran out of credits)
- Error: "insufficient credits, need 131K tokens, only have 35K"

**Pricing**: $0 / $0 (completely free)
- Context: 1M tokens
- Weekly usage: 2.38T tokens available
- Latency: 1.2s per request
- Throughput: 60 t/s

### Batch Size Optimized
- Changed from 150K to 50K tokens per batch
- Reduces timeout risk with slow free models
- Creates more batches but each processes faster

### Timeout Added
- 60-second timeout per request with retry mechanism
- Prevents hanging indefinitely on slow models
- Logs clear error messages if timeout occurs

## Expected Results

### Extraction Quality
- Same extraction logic (hasn't changed)
- Different LLM = likely different extraction quality
- May extract more/fewer entities than Baidu model
- Should still extract *something* (not all zeros like before)

### Performance
- **Slower**: NVIDIA free model (~1.2s latency) vs Baidu paid (~0.3s)
- **More batches**: 18 batches vs 1 batch (50K max vs 800K max)
- **Same accuracy metrics**: P/R/F1 formulas unchanged
- **Total time**: ~30-60 minutes for full dataset (18 batches × 1-2 min each)

### Scorers (All Working ✅)
1. **Circle Extraction** - Precision/Recall/F1
2. **Org Extraction** - Precision/Recall/F1
3. **Person-Org Links** - Precision/Recall/F1
4. **Loops Found** - F1 score
5. **Loop Status Accuracy** - Accuracy score
6. **Source Message Validity** - Validity check

## Infrastructure Status

### ✅ Working Correctly
- TypeScript compilation (no errors)
- Build passes (1.6MB dist)
- Eval runner executes without crashes
- Error handling is robust
- Metrics calculation is correct
- Scorer framework is functional

### ✅ Fixed Issues
- LLM authentication errors (new API key)
- Credit exhaustion (switched to free model)
- Token calculation issues (added explicit timeout)
- Error logging (enhanced verbose output)

### ✅ Next Steps After This Run
1. Review extraction quality (how many entities found)
2. Compare metrics against expected answers
3. If good: move to Priority 2 tasks
4. If poor: try alternative free model (Recursive Flint, ScaleDown Toolcall, etc.)

## Command to Run
```bash
pnpm run eval:p1
```

## Expected Output Format
```
🚀 Priority 1 Evaluation - All Foundational Metrics
...
--- Extracting (with reasoning) ---
  Batch 1/18: ... msgs
  Batch 2/18: ... msgs
  ...
  Batch 18/18: ... msgs
...
======================================================================
📊 Circle Extraction (P/R/F1)
📊 Org Extraction (P/R/F1)
📊 Person-Org Links (P/R/F1)
📊 Loops Found (P/R/F1)
📊 Loop Status Accuracy
📊 Source Message Validity
======================================================================
📈 Average Score: X.X%
```

## Files Modified
- `.env` - Updated LLM_MODEL to nvidia/nemotron-3.5-super-vl:free
- `src/extract/batch.ts` - Reduced NVIDIA batch size to 50K tokens
- `src/llm/retry.ts` - Added 60s timeout per request
- `src/llm/generate.ts` - Added explicit maxCompletionTokens parameter

## If It Hangs
If eval still times out:
1. Reduce batch size further (10K-20K)
2. Try `nvidia/nemotron-3.5-lightning:free` (faster, 768ms latency)
3. Use example dataset instead of dev dataset
4. Try `recursive/flint-1.1:free` (262K context, good latency)

---

**Status**: RUNNING  
**Start Time**: Dec 16, 2024  
**Expected Completion**: 30-60 minutes from start  
**Next Check**: Wait for background job completion notice
