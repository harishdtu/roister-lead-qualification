# Submission

Deployment is not published in this worktree. Manual credentials and approval are required for Neon, live OpenAI, and public publication.

Required manual actions:

1. Set `DATABASE_URL` to a real Neon PostgreSQL connection string in `.env.local`.
2. Set a real `OPENAI_API_KEY`.
3. Remove mock/JSON test environment variables.
4. Deploy to Vercel and configure production environment variables.
5. Approve repository and public deployment publication.
