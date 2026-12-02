# Submission

Deployment is not published in this worktree. Manual credentials and approval are required for Neon, live OpenAI, and public publication.

Required manual actions:

1. Set `DATABASE_URL` to a real Neon PostgreSQL connection string in `.env.local`.
2. Set a real `OPENAI_API_KEY`.
3. Remove mock/JSON test environment variables.
4. Deploy to Vercel and configure production environment variables.
5. Approve repository and public deployment publication.

## Verified links

- Public GitHub repository: https://github.com/harishdtu/roister-lead-qualification
- Public application: https://roister-lead-qualification-nu.vercel.app

## Verified live results

- Neon: live `SELECT 1` succeeded and the required campaign/lead/cache/job tables were created.
- Gemini: `gemini-2.5-flash` live prompt generation and classification succeeded.
- Official 337-row sample: 114 blank, 6 malformed, 7 duplicate, 210 remaining, 35 company fit, 175 company no-fit, 20 title fit, 15 title no-fit, 0 personal-email drops, 1 domain mismatch, 19 final qualified.
- Export: 19 CSV rows, exactly matching the 19 persisted qualified leads.
- Restart: completed campaign reopened after application restart with all 337 leads.
- Production synthetic smoke: public homepage and campaign API returned HTTP success; real Gemini processing completed; unauthenticated campaign listing returned 0 campaigns.
