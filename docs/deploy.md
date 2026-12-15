# Deploying METS Fitness

METS needs only Node 22 and Postgres. No paid API keys: every calculator, the food engine, split ranking and
coaching rules run without them. Three variables are required:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Postgres connection string |
| `BETTER_AUTH_SECRET` | 32+ random characters: `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | The public origin, e.g. `https://mets.example.com`. Sign-in refuses other origins. |

Optional: `AUTH_IP_HEADER` (see each host below), and `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`,
`FDC_API_KEY` to turn on the text assistants. Leave them out and the app hides those buttons.

Run migrations once per release before the new version takes traffic: `DATABASE_URL=… npm run db:migrate`.

## Docker Compose (VPS or local)

```bash
BETTER_AUTH_SECRET=$(openssl rand -base64 32) BETTER_AUTH_URL=https://mets.example.com docker compose up -d --build
```

This starts Postgres 17 with a named volume, runs migrations in a one-shot `migrate` service, then serves the
standalone Next.js build on port 3000 as a non-root user with a health check. Put a reverse proxy with TLS in front
(Caddy, nginx, Traefik) and set `AUTH_IP_HEADER` to the header it overwrites, such as `x-real-ip`.

The image alone: `docker build -t mets .` then run it with the three variables.

## Vercel

1. Create a Postgres database (Neon, Supabase or Vercel Postgres) and copy its connection string.
2. Import the repository in Vercel. `vercel.json` already sets the Next.js build.
3. Add `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` (your Vercel domain) and
   `AUTH_IP_HEADER=x-vercel-forwarded-for` under Project Settings → Environment Variables.
4. Run the migrations from your machine: `DATABASE_URL=<production url> npm run db:migrate`.
5. Deploy.

Use a pooled connection string for serverless hosts; the client opens up to 10 connections per instance.

## Before going live

- Back up the database; `docker compose` keeps it in the `mets-db` volume.
- Email verification and password reset aren't built yet, so a forgotten password needs a database reset.
