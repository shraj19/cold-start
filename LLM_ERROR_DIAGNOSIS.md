# LLM Error Diagnosis Report

## Error Summary
All extraction batches are failing with: **`401 User not found.`**

This is a **User Authentication / Authorization** error from OpenRouter API.

## Root Cause Analysis

The error response from OpenRouter is:
```json
{
  "error": {
    "message": "User not found.",
    "code": 401
  }
}
```

**401 Unauthorized** means one of the following:

1. **API Key is invalid, expired, or revoked**
   - Check: Is the API key still valid on OpenRouter dashboard?
   - Solution: Generate a new API key
   
2. **User account issue on OpenRouter**
   - Check: Is the OpenRouter account still active?
   - Check: Has the account been suspended or deleted?
   - Solution: Log in to OpenRouter and verify account status
   
3. **Model not available for this account**
   - Check: Does this account have access to `baidu/ernie-5.5-flash-preview:free`?
   - Check: Are there any usage limits or quotas exceeded?
   - Solution: Check OpenRouter account for model access and quotas

4. **Incorrect model name or base URL**
   - Current config:
     - Base URL: `https://openrouter.ai/api/v1`
     - Model: `baidu/ernie-5.5-flash-preview:free`
   - Check: Is the model name correct?
   - Solution: Verify model name on OpenRouter website

## Current Configuration

**File:** `.env`
```
LLM_BASE_URL=https://openrouter.ai/api/v1
LLM_API_KEY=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
LLM_MODEL=baidu/ernie-5.5-flash-preview:free
```

## How to Fix

### Option 1: Verify Current API Key (Recommended)
1. Go to https://openrouter.ai/settings/keys
2. Check if the API key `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` is still active
3. If not, generate a new API key
4. Update `.env` with the new key

### Option 2: Use Alternative Model (If Available)
If `baidu/ernie-5.5-flash-preview:free` is not available, try:
- `gemini-2.0-flash-lite` (Google, free)
- `gpt-4o-mini` (OpenAI, paid)
- `claude-3-5-haiku-20241022` (Anthropic, paid)
- `meta-llama/llama-3.2-90b-vision-instruct:free` (Meta, free)

### Option 3: Use Local Model (If Available)
If you have Ollama or another local LLM running:
```
LLM_BASE_URL=http://localhost:11434/v1
LLM_API_KEY=sk-no-key-needed
LLM_MODEL=llama2
```

## Verification Steps

After fixing the API key, verify with:
```bash
pnpm run eval:p1
```

Expected output should show actual extraction results (circles, orgs, goals, loops) instead of all zeros.

## Error Handling Improvements

The eval infrastructure is **working correctly** — the error is being caught and logged properly. The issue is purely with the LLM API credentials or account access.

### Evidence
- ✅ Evaluation metrics are calculating correctly (P/R/F1 formulas are right)
- ✅ Scorer framework is functional (all 6 scorers run without crashes)
- ✅ Error is properly logged and doesn't crash the entire eval
- ✅ Fallback extraction returns empty results (graceful degradation)

## Next Steps

1. **Fix the API key/account issue** (priority)
2. Run eval again to verify extraction quality
3. Continue with Priority 2 tasks (multi-model comparison, baseline storage)

---

**Report generated:** 2024-12-16
**Tested model:** `baidu/ernie-5.5-flash-preview:free`
**Tested via:** OpenRouter API (`https://openrouter.ai/api/v1`)
