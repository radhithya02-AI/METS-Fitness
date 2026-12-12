# METS Fitness

METS turns workouts, nutrition, body stats and daily logs into clear progress data, in one
responsive web app for phone, tablet and laptop.

## Stack

Next.js (App Router) · TypeScript strict · Zod · PostgreSQL with Drizzle · Tailwind CSS ·
Vitest with PGlite (real Postgres in-process for tests).

## Modules

Dependencies only point inward to `domain/`. `npm run deps:check` fails the build on any violation.

| Module | Owns |
| --- | --- |
| `src/domain` | Zod schemas, validation rules, calculators (energy, macros, volume, weight trend, habits), units, the error envelope. Imports nothing but Zod. |
| `src/data` | Drizzle tables, migrations (`drizzle/`), one generic repository: idempotent create, optimistic-concurrency update, soft delete. |
| `src/ai` | Task contracts, model routing config, router with timeout, fallback, schema validation and a grounding check. No provider adapters yet. |
| `src/server` | HTTP handlers for every entity and the day summary; auth; one response envelope. |
| `src/ui` | Responsive shell, request states, typed API client. Reaches the backend only over HTTP. |
| `src/app` | Next.js routes. Pages render `ui/`; files under `app/api` forward to `server/`. |

Each entity is stored in its own table with the same columns (`id`, `user_id`, `local_date`,
`parent_id`, `data`, `version`, timestamps, `deleted_at`). `data` holds the entity validated by its
Zod schema, so nested parts such as meal items and workout sets stay together and are re-validated
on every read.

## API

`/api/v1/{entity}` (GET list with `?from=&to=`, POST create) and `/api/v1/{entity}/{id}` (GET,
PATCH with `{ version, data }`, DELETE with `?version=`). Entities: `profile`, `targets`,
`exercises`, `habits`, `workouts`, `meals`, `weights`, `habitLogs`. `/api/v1/day/{YYYY-MM-DD}`
returns the derived day summary. Responses are `{ data, warnings? }` or `{ error }`.

## Commands

```bash
cp .env.example .env    # set DATABASE_URL and DEV_USER_ID
npm install
npm run db:migrate      # apply migrations to DATABASE_URL
npm run dev
npm run check           # typecheck, module boundaries, dead code, tests with coverage
```

## Not built yet

- Production sign-in. `devAuth` serves local development only and refuses every request in production.
- Provider adapters for the AI router (need API keys), and the FoodData Central lookup for `food_parse`.
- Feature screens for logging. Today shows the live day summary; other tabs are empty states.

Model research and routing decisions: [docs/ai-routing.md](docs/ai-routing.md).
