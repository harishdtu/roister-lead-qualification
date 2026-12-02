# Test Report

## Deterministic tests

Command: `npm test`

Result: 46 tests passed across qualification and LLM validation suites.

## Production build

Command: `npm run typecheck && npm run build`

Result: passed.

## Mock infrastructure smoke test

Environment:

- `LLM_PROVIDER=mock`
- `LOCAL_JSON_FALLBACK=true`
- Official 337-row sample CSV and ICP PDF

Results:

- Total imported: 337
- Blank: 114
- Malformed: 6
- Duplicate: 7
- Remaining: 210
- Company fit: 210
- Title fit: 210
- Personal email drops: 3
- Domain mismatch drops: 22
- Final qualified: 185
- Exported rows: 185

This is infrastructure validation only, not real ICP/LLM qualification evidence.

## Mock benchmark

`npm run benchmark` completed for 1,000, 5,000, and 10,000 synthetic leads. Actual results are in `docs/BENCHMARKS.md`.

## Live provider and database verification

- Neon `SELECT 1` succeeded against database `neondb`.
- Neon tables `campaigns`, `campaign_leads`, `qualification_cache`, and `processing_jobs` exist.
- Gemini `gemini-2.5-flash` returned HTTP 200 for a minimal live call.
- Prompt generation returned separate company and title prompts.
- Controlled prompt editing changed a live Gemini result from `fit` to `no_fit`.
- Official 337-row sample was processed with real Gemini and Neon.
- Application restart reopened the completed campaign with 337 leads and the same summary.
