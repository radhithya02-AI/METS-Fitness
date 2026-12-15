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

## Vercel (free Hobby plan + free Neon Postgres)

On Vercel `AUTH_IP_HEADER` defaults to `x-vercel-forwarded-for`, and `BETTER_AUTH_URL` falls back to
`VERCEL_PROJECT_PRODUCTION_URL`. Set `BETTER_AUTH_URL` to the exact public URL anyway (e.g.
`https://mets-fitness.vercel.app`): on the first live deploy the fallback didn't match the domain people use, and
sign-up was refused with "Invalid origin". Production builds run the
database migrations first (`npm run build:vercel`), so there is no separate migrate step.

1. Import the GitHub repository at https://vercel.com/new (Framework: Next.js; `vercel.json` sets the rest).
2. In the project, open **Storage → Create Database → Neon** (free tier) and connect it to Production. This adds
   `DATABASE_URL`.
3. Under **Settings → Environment Variables**, add for Production: `BETTER_AUTH_SECRET` (output of
   `openssl rand -base64 32`) and `BETTER_AUTH_URL` (your production URL).
4. **Deployments → Redeploy** the latest production deployment. Every push to `main` deploys again.

With the CLI instead: `npx vercel login`, `npx vercel link`, `npx vercel integration add neon`,
`npx vercel env add BETTER_AUTH_SECRET production`, `npx vercel deploy --prod`.

Use a pooled connection string for serverless hosts; the client opens up to 10 connections per instance.

## Custom domain (e.g. mets.in)

1. Own the domain at a registrar (GoDaddy, Namecheap, Cloudflare, BigRock…).
2. In Vercel: **Settings → Domains → Add** `mets.in` and `www.mets.in`.
3. At the registrar's DNS, add the records Vercel shows. Usually:
   - apex `mets.in`: `A` record, host `@`, value `76.76.21.21`
   - `www.mets.in`: `CNAME` record, host `www`, value `cname.vercel-dns.com`

   Vercel may show a project-specific value instead; use exactly what it displays. HTTPS is issued
   automatically once DNS resolves (minutes to a few hours).
4. Set `BETTER_AUTH_URL=https://mets.in` in Production and redeploy, so sign-in accepts the new origin.

## Before going live

- Back up the database; `docker compose` keeps it in the `mets-db` volume.
- Email verification and password reset aren't built yet, so a forgotten password needs a database reset.
