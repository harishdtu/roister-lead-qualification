# Production acceptance audit

| Requirement | Evidence | Status | Limitation |
|---|---|---|---|
| Campaign dashboard and creation | Public Playwright run | Verified | - |
| CSV upload and preprocessing | Seven-row synthetic production fixture | Verified | 3 MB file / 5,000-row cap |
| ICP PDF upload and prompt generation | Official ICP PDF uploaded; Gemini prompts shown in UI | Verified | Synthetic generated PDF did not parse; arbitrary PDFs are not certified |
| Prompt editing | Public UI edit persisted and affected production classification | Verified | - |
| Live qualification | Real Gemini and Neon; 1 qualified synthetic lead | Verified | Job is synchronous |
| Funnel reconciliation and export | All counters reconcile; 1 persisted qualified record and 1 exported row | Verified | - |
| Progress display | Public UI showed start and company-fit progress | Verified | No durable background worker |
| Refresh and previous campaigns | Refreshed and reopened after creating a second campaign in the same browser | Verified | - |
| Filtering and CSV download | One-result filter and successful browser download; export endpoint 200 | Verified | - |
| Layout and browser errors | No overflow at 1440px / 390px; final page loaded `/icon.svg` with no console errors or failed resources | Verified | - |
| Anonymous session isolation | Independent sessions; list restricted to own campaign; cross-session GET, PATCH, export, and process all 404 | Verified | Anonymous cookie can be cleared |
| Public API bounds | DB-backed daily per-owner quotas and byte/row caps; campaign creation returned 429 at a seeded limit | Verified | Not an identity-verified anti-abuse control |
| Pause/resume | UI/API paths exist | Untested | Active-job semantics not verified |
| Browser-close recovery | Not tested | Not verified | A single synchronous Vercel request; no durable worker |
| Thousands of production leads | Batches, result cache, and 5,000-row input cap | Not verified | Serverless runtime and 100-request daily quota may stop larger jobs |
| Real official sample | 337 rows, 19 qualified, export 19 | Verified | Not a large-scale throughput benchmark |
| Mock benchmark | Synthetic in-memory mock results recorded in `BENCHMARKS.md` | Verified as mock only | Not Gemini or Neon throughput |

## Synthetic production funnel

Seven rows produced:

- Preprocessing: 1 blank, 1 malformed, 1 duplicate removed; 4 remaining.
- Company: 3 fit, 1 no-fit.
- Title: 2 fit, 1 no-fit.
- Post-checks: 0 personal email, 1 domain mismatch, 1 qualified.
- Export: exactly 1 data row.

The successful run used a known-good official ICP PDF to generate prompts, then edited them to synthetic acceptance criteria. Qualification decisions were made by the live LLM, not hardcoded. The separate synthetic PDF fixture failed text extraction.

The prompt criteria were generic attributes: U.S. market research/consulting firms with 20-200 employees, specified decision-maker title categories, and the post-check requiring a company-domain-matching email. No fixture company or contact name appeared in the prompts.

## Operational findings

- Production credentials and database values are not included in this report.
- Per-token daily limits: 10 campaigns, 20 uploads, 100 real LLM requests.
- Per-upload limits: 3 MB CSV, 1 MB PDF, 4 MB combined, and 5,000 CSV rows.
- The worker does not run independently of the synchronous Vercel API request. Do not promise completion after browser closure, automatic retry, or durable recovery.
