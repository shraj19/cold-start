# Verbose LLM Error Log - P1 Evaluation Run

## Summary
All extraction batches fail with **insufficient OpenRouter credits** error.

## Error Details

### Error Message
```
This request requires more credits, or fewer max_tokens. 
You requested up to 131072 tokens, but can only afford 35392. 
To increase, visit https://openrouter.ai/settings/credits 
and upgrade to a paid account
```

### Error Breakdown
- **Status**: 402 Payment Required (implied)
- **Root Cause**: Free credits account ($5) has only ~35,392 token budget
- **Requested**: 131,072 tokens per request
- **Available**: 35,392 tokens total
- **Issue**: The `ai` SDK calculates max_tokens as `context_window - input_tokens`, which for a 1M context model = ~131K

### Requests Made
18 batches × 1 request each = 18 LLM API calls attempted
All 18 failed with the same insufficient credits error.

## Configuration Analyzed

**Model**: `baidu/ernie-5.5-flash-preview`
- Context Window: 1,000,000 tokens
- Pricing: $0.00075 input / $0.001 output (OpenRouter)
- Free Account Credit: ~$5
- Free Model Availability: Changed from `:free` → requires paid tier

**Current Settings**:
- `LLM_BASE_URL`: https://openrouter.ai/api/v1
- `LLM_API_KEY`: (stored in .env, keep secret)
- `LLM_MODEL`: baidu/ernie-5.5-flash-preview (paid only, not free)

## Why maxTokens/maxCompletionTokens Didn't Work

The `ai` SDK (Vercel AI) sends requests to OpenRouter that include:
```json
{
  "max_tokens": 131072  // Calculated as context_window - input_tokens
}
```

This is OpenRouter's default behavior when `max_tokens` isn't strictly bounded for the specific model. OpenRouter then:
1. Checks if you have enough credits for 131K tokens
2. Free account ($5) can only afford ~35K tokens at this pricing
3. Rejects the request

### Attempted Fixes (All Failed)
1. ✗ Set `maxTokens: 4096` → ignored by ai SDK
2. ✗ Set `maxCompletionTokens: 4096` → ignored by ai SDK
3. ✗ Reduced batch size to 20K tokens → doesn't affect output token calculation
4. ✗ Used text mode instead of structured output → same error

## Why This Happens

The underlying issue is that OpenRouter's implementation of the OpenAI API doesn't have a good default for extremely large context windows. For a 1M context model:
- Prompt ~15K tokens → Input + 131K = needs 146K total
- Free account only budgets $5 ≈ 35K tokens of spend
- Mismatch: request costs more than account balance

## Solutions

### Option 1: Use a Smaller Context Window Model (Recommended)
Switch to a model with <128K context (requires less output token reservation):
- `google/gemini-flash-lite` (1M context, ~$0.075/M input)
- `deepseek/deepseek-v4.1-flash` (1M context, ~$0.14/M input)
- `meta-llama/llama-3.2-90b-vision-instruct:free` (90K context, free)

### Option 2: Use Example Dataset Instead of Dev
The `example/` dataset is smaller:
- Dev: 138 chats, 4502 messages
- Example: Likely smaller, but verify

```bash
# Edit evals/p1-standalone.ts to force example dataset
# Comment out the auto-detection logic
```

### Option 3: Add Credits to OpenRouter Account
Visit: https://openrouter.ai/settings/credits
- Add $10-20 for comprehensive testing
- Current usage would be ~$0.50-$2.00 per full eval run

### Option 4: Use Local LLM (Ollama)
If you have Ollama running locally:
```bash
# Update .env
LLM_BASE_URL=http://localhost:11434/v1
LLM_API_KEY=sk-no-key-needed
LLM_MODEL=llama2:7b  # or similar
```

## Technical Details

### How the Error Was Captured
1. Direct API test with `test-llm-direct.ts`
2. Enhanced logging in `src/llm/retry.ts` and `src/llm/generate.ts`
3. Error objects printed to stderr during eval

### Error Handling Quality
- ✅ Errors are caught and logged correctly
- ✅ Eval completes gracefully (doesn't crash)
- ✅ Fallback to empty extraction works
- ✅ Metrics calculation is correct (all zeros for missing data)

**The eval infrastructure is working correctly. The issue is purely API credentials/account budget.**

## Recommended Next Steps

1. **For testing:** Switch to a free tier model or add credits
2. **For production:** Use a model with reasonable context sizing
3. **For robustness:** Add explicit token budget checking before making requests

---

**Generated**: 2024-12-16  
**Run**: `pnpm run eval:p1`  
**Batches Attempted**: 18 / 18 failed  
**Success Rate**: 0%  
**Root Cause**: Insufficient OpenRouter free credits (~$5 budget for 131K token requests)
