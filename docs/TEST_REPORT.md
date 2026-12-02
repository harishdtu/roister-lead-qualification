# Acceptance test report

## Local checks

| Command | Result |
|---|---|
| `npm run lint` | Passed |
| `npm run typecheck` | Passed |
| `npm test` | Passed: 46 tests |
| `npm run build` | Passed |
| `git diff --check` | Passed |

CI run on `main` for commit `a22f18289a71181a566aa1dfe708548a56e8ead8` completed successfully. The final documentation/icon commit triggers a new CI run.

## Live Gemini and Neon

The public application processed a seven-row synthetic fixture with real Gemini and Neon:

| Measure | Result |
|---|---:|
| Imported | 7 |
| Blank / malformed / duplicate | 1 / 1 / 1 |
| Remaining | 4 |
| Company fit / no-fit | 3 / 1 |
| Title fit / no-fit | 2 / 1 |
| Personal-email drops / domain mismatches | 0 / 1 |
| Qualified | 1 |
| Exported data rows | 1 |

The matching synthetic lead was persisted and exported. The campaign used a successfully uploaded official ICP PDF to generate Gemini prompts; the prompts were edited to clear synthetic criteria and then used for live classification. The generated synthetic ICP PDF fixture failed text extraction, so it was not used in that successful run.

The criteria were general attributes, not test identities: U.S. market research/consulting companies with 20-200 employees, Director of Sales or Chief Marketing Officer titles, and a company-domain match for email. The prompts did not name any fixture company or contact.

The separate official 337-row production sample was processed with real Gemini and Neon: 19 qualified leads, 19 persisted/exported rows. These are live-provider results, not mock benchmarks.

## Public browser workflow

Playwright against the deployed URL verified campaign creation, CSV and official ICP PDF upload, generated prompt visibility, prompt editing, progress display, result filtering, CSV download, refresh persistence, and reopening an earlier campaign after creating another. The download event succeeded and the export endpoint returned HTTP 200 with one CSV data row. Layout widths matched the viewport at 1440px and 390px.

A browser-console 404 for `/favicon.ico` was traced to the missing app icon. After adding `app/icon.svg`, the final deployed browser run loaded the icon and reported no console errors or failed resources.

Screenshot: [production-acceptance.png](screenshots/production-acceptance.png).

## Isolation and quotas

With two independent anonymous cookie sessions, each campaign list contained only its own campaign. Session B received 404 for session A's detail, prompt PATCH, export, and process routes. A request without an owner cookie returned an empty list.

The production routes now cap each owner token at 10 campaigns/day, 20 uploads/day, and 100 real LLM requests/day. The database-backed counter was exercised at the campaign cap and the public API returned HTTP 429. Upload limits are 3 MB CSV, 1 MB PDF, 4 MB combined, and 5,000 rows. Quotas are per anonymous token and can be reset by clearing cookies; no IP/account-based quota was verified.

## Mock-only performance

`npm run benchmark` measures deterministic synthetic work in memory. The recorded 10,000-row result of 99,537 rows/sec is mock-provider throughput only. It must not be interpreted as Gemini, Neon, or production throughput.

## Reliability limitations

Qualification is synchronous within a Vercel API request. Browser-close continuation, active pause/resume, durable worker recovery, and thousands-row production throughput were not verified. The 5,000-row import limit and batching do not guarantee completion within serverless execution limits; the daily real-LLM request cap may also stop a larger job.
