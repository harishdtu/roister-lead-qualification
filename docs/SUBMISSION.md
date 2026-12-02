# Final submission acceptance

## Public links

- Application: https://roister-lead-qualification-nu.vercel.app
- Repository: https://github.com/harishdtu/roister-lead-qualification

## Live Gemini + Neon qualification

The public production workflow completed with a seven-row synthetic CSV and real Gemini/Neon. The known-good official ICP PDF was uploaded successfully and generated prompts. Those editable prompts were then changed to simple, explicit synthetic criteria; no qualification decisions were hardcoded.

Criteria were attribute-based: U.S. market research/consulting firms with 20-200 employees, decision-maker titles of Director of Sales or Chief Marketing Officer, and the existing post-check requiring the email domain to match the company domain. The fixture included an out-of-ICP company, an unsuitable title, a company-domain mismatch, a duplicate, a blank email, and a malformed email; the prompts did not name any test company or contact.

| Funnel stage | Count |
|---|---:|
| Imported | 7 |
| Blank email | 1 |
| Malformed email | 1 |
| Duplicate email | 1 |
| Remaining after preprocessing | 4 |
| Company fit | 3 |
| Company no-fit | 1 |
| Title fit | 2 |
| Title no-fit | 1 |
| Personal email drops | 0 |
| Domain mismatches | 1 |
| Qualified | 1 |
| Exported CSV data rows | 1 |

All funnel equations reconcile: 7 inputs minus the three preprocessing drops equals 4; 4 equals 3 company fits plus 1 no-fit; 3 equals 2 title fits plus 1 no-fit; 2 equals 0 personal emails, 1 domain mismatch, and 1 qualified lead. The qualified synthetic lead was persisted in Neon and appeared in the production export.

Separately, the official 337-row production sample was processed with real Gemini and Neon: 19 qualified leads were persisted and the export contained 19 data rows.

## Browser acceptance

Playwright was run against the public app using synthetic lead data:

- Campaign creation and campaign history/reopening worked.
- CSV and the official ICP PDF uploaded; Gemini-generated prompts were visible and prompt edits persisted.
- Processing progress updated through the live workflow.
- Results and summary counts matched the funnel above; filtering returned the one expected synthetic lead.
- The Export CSV button produced a download; the export endpoint returned HTTP 200 with exactly one data row.
- Refresh preserved campaign state and earlier campaigns remained reopenable after another campaign was created.
- Desktop (1440px) and mobile (390px) document widths matched their viewport widths.
- The final deployed page loaded `/icon.svg`; there were no browser console errors or failed resources.

The acceptance screenshot is [production-acceptance.png](screenshots/production-acceptance.png).

## Security isolation and usage limits

Two independent anonymous browser sessions were tested. Each session listed only its own campaign. Using session B's cookie, access to session A's campaign details, prompt modification, CSV export, and processing all returned HTTP 404. A request without an owner cookie received an empty campaign list.

Production limits are 10 campaign creations, 20 uploads, and 100 real LLM requests per owner token per database day. The database quota counter rejected a production campaign-creation request with HTTP 429 at its configured limit. Uploads are capped at 3 MB CSV, 1 MB PDF, 4 MB combined, and 5,000 imported rows. These are anonymous-cookie quotas, not strong identity-based abuse controls; clearing cookies can establish a new quota token.

## Verified vs. unverified features

**Verified:** real Gemini + Neon workflow using generic attribute-based criteria rather than named lead decisions, official ICP PDF prompt generation, editable prompts, prompt/payload/model result caching, campaign persistence across refresh, session-scoped campaign access, CSV export, browser filtering, live UI progress, daily quota enforcement, deterministic unit tests, and mock-provider benchmarks.

**Not verified or not production-backed:** OpenAI provider, arbitrary PDF compatibility, active-job pause/resume behavior, continuation after closing the browser, durable worker recovery, and thousands-row production throughput. The synthetic PDF fixture failed extraction; its qualification criteria were supplied through prompt editing instead. No external worker is deployed.

## Reliability and large jobs

Qualification runs synchronously in one Vercel API request; the browser-close behavior and interrupted-job recovery were not proven. Although the import cap is 5,000 rows and qualification batches are bounded, a large job may exceed the serverless execution limit or the per-token daily LLM cap. Do not treat the mock benchmark's 99,537 rows/sec as real Gemini or Neon throughput.

## CI and release checks

- Latest GitHub Actions CI run: [CI on main](https://github.com/harishdtu/roister-lead-qualification/actions).
- Local final checks: `npm run lint`, `npm run typecheck`, `npm test` (46 passed), `npm run build`, and `git diff --check`.
- Google submission form was not submitted.
