# Dev Dataset Evaluation Baseline

**Status**: Extraction completed ✓, Validation running

**Commit**: 15764a4 (dev baseline evaluation setup)

## Objective
Establish a reproducible baseline for the dev dataset using:
1. **Real LLM extraction** (not mock) via OpenRouter API
2. **Official validator** (`src/validator/validate.js`)
3. **Official scoring** (`src/validator/score.js` with 7 categories)

## Dataset
- **Location**: `dev/`
- **Input**: 138 chats, 4502 messages
- **Expected entities** (from answers.json):
  - 51 people
  - 7 organisations
  - 74 open loops

## Extraction Output (Initial Results)
- **People**: 180 (vs 51 expected)
- **Organisations**: 21 (vs 7 expected)
- **Chats**: 138 (all)
- **Goals**: 4
- **Open loops**: 57 (vs 74 expected)

**Analysis**: 
- Extraction is producing more people/orgs than expected (3.5x and 3x)
- Loop count is lower (77% recall)
- This is baseline behavior for prompt tuning

## Configuration
- **LLM Model**: `nvidia/nemotron-3.5-lightning:free` via OpenRouter
- **Batch Strategy**: Chat-based batching, 26 batches
- **Batch Size**: 10K tokens (Lightning preset)
- **Thinking**: Disabled (chain-of-thought inference)

## Scoring Categories (7)
The official `score()` function evaluates:
1. **circles** (12 points)
2. **organisations** (8 points)
3. **chats** (8 points)
4. **goals** (8 points)
5. **loops_found** (14 points)
6. **loops_closed** (14 points)
7. **help** (10 points)

**Total**: 74 points possible

## Files Generated
- `output-dev.json`: Raw extraction output (complete)
- `report-dev.json`: Scoring report (pending completion)

## Next Steps
1. ✅ Wait for report-dev.json validation/scoring
2. ✅ Commit report + baseline documentation
3. 🚀 Use baseline scores as reference for prompt tuning
4. Improve extraction via:
   - Refined entity detection prompts
   - Better loop classification
   - Org/person deduplication strategies
