<p align="center">
  <img src="docs/media/hero.svg" alt="METS Fitness: an energy ring orbits the METS wordmark" width="100%">
</p>

<p align="center">
  <b>Your workouts, food and body data, turned into one clear daily plan.</b><br>
  A responsive fitness coach for phone, tablet and laptop. Every number is computed on your device or your server, with <b>zero paid API keys</b>.
</p>

<p align="center">
  <a href="https://mets-fitness.vercel.app"><b>▶ Live app: mets-fitness.vercel.app</b></a>
</p>

<p align="center">
  <a href="https://github.com/radhithya02-AI/METS-Fitness/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/radhithya02-AI/METS-Fitness/actions/workflows/ci.yml/badge.svg"></a>
  <img alt="Tests" src="https://img.shields.io/badge/tests-302%20passing-C6FF00?labelColor=0A0B0D">
  <img alt="Coverage" src="https://img.shields.io/badge/coverage-97.8%25-C6FF00?labelColor=0A0B0D">
  <img alt="Offline evals" src="https://img.shields.io/badge/offline%20evals-17%2F17-C6FF00?labelColor=0A0B0D">
  <img alt="API keys" src="https://img.shields.io/badge/paid%20API%20keys-0-C6FF00?labelColor=0A0B0D">
  <img alt="Stack" src="https://img.shields.io/badge/Next.js%2016%20·%20TypeScript%20·%20Postgres-1b1e23?labelColor=0A0B0D">
</p>

<p align="center">
  <img src="docs/media/demo.webp" alt="Demo: the 3D energy core on Today, choosing a ranked split with the warp transition, the offline ingredient calculator and the close-the-gap meal ideas" width="880">
</p>

---

## What it does

| | |
|---|---|
| <img src="docs/media/showcase-today-1280.png" alt="Today: 3D energy core with calories and macros left, and the offline coach brief" width="420"> | **3D Energy Core and Coach Brief.** Today shows what's left to eat as a living three.js core with one ring per macro, then a short brief written by deterministic rules: today's split day, carbs moved onto training days, protein pace and missed sessions. 30 fps on touch, pauses off-screen, falls back to SVG, and holds still for reduced motion. |
| <img src="docs/media/split-ranking-1280.png" alt="Seven training splits ranked against your days, experience, focus, equipment and session length" width="420"> | **Ranked splits.** Seven proven splits (full body to body-part) are scored against your days per week, experience, focus, equipment and session length, with the reason for every rank. Pick the coach's plan or build your own, and the app warps you into it. |
| <img src="docs/media/split-warp-1280.png" alt="The kinetic warp transition after choosing a split" width="420"> | **Kinetic warp transition.** Choosing a split launches a short rays-and-rings sequence with your week laid out. Skippable, and shortened for reduced motion. |
| <img src="docs/media/meal-calculator-1280.png" alt="Offline ingredient calculator breaking a soya bhurji recipe into per-ingredient macros" width="420"> | **Offline ingredient calculator.** Type `Soya bhurji: 80g soya chunks, 1 onion, 1 tomato, 1 tsp oil, 2 rotis` and get per-ingredient and per-meal macros instantly. 117 Indian and global foods plus 35 dishes from USDA SR, IFCT and labels, with cups, bowls, pieces, tsp and fractions. Add your own foods. |
| <img src="docs/media/overload-1280.png" alt="Overload autopilot suggesting the next weight and reps for every exercise" width="420"> | **Overload autopilot.** Double progression on every lift: add reps until every set hits the top of the range, then add the smallest real plate jump; deload 10% after two stalled sessions. The next session opens pre-filled. |
| <img src="docs/media/showcase-progress-1280.png" alt="Progress: split adherence, weekly volume, weight pace against the goal, eating against targets" width="420"> | **Progress that follows the plan.** Split adherence, weekly volume trend, weight pace against your goal and eating against targets, all aligned to the active split. After 10 logged days METS measures your real energy use from intake and weight trend. |

<details>
<summary><b>Mobile and light mode</b></summary>
<p>
  <img src="docs/media/showcase-today-375.png" alt="Today on a phone" width="220">
  <img src="docs/media/showcase-training-375.png" alt="Training plan on a phone" width="220">
  <img src="docs/media/showcase-nutrition-375.png" alt="Nutrition on a phone" width="220">
</p>
<p><img src="docs/media/showcase-today-1280-light.png" alt="Today in light mode" width="720"></p>
</details>

## The math, in brief

- **Energy.** Mifflin-St Jeor BMR × activity. Deficits are capped at 25% of TDEE and surpluses at 15%, with floors of 1,500 kcal (men) and 1,200 kcal (women). Protein 2.0 g/kg when losing and 1.8 g/kg otherwise, fat 0.7 to 0.9 g/kg held to 20 to 35% of calories, carbs fill the rest. Heavier bodies use their weight at BMI 27 for the g/kg math.
- **Split-aware days.** Training days get 10% more calories as carbs, rest days give them back, and the weekly total stays the same.
- **Measured TDEE.** Average intake plus the least-squares weight slope × 7,700 kcal/kg over 28 days, once there are 10 logged days and 10 days of weigh-ins.
- **Close the gap.** Food combos sized to your next meal and ranked by how well they fit what's left, filtered for veg, egg or any diet.

All of it lives in `src/domain`: pure, deterministic TypeScript with no I/O, so the browser runs the same code offline.

## Architecture

<p align="center"><img src="docs/media/architecture.svg" alt="Five modules: ui talks to server over HTTP; server uses data and ai; every module imports domain, which imports nothing but Zod" width="100%"></p>

| Module | Owns |
| --- | --- |
| `src/domain` | Zod schemas and every calculator: energy and macros, food engine, splits and plans, coaching, weight trend, habits. Imports nothing but Zod. |
| `src/data` | Drizzle tables, migrations (`drizzle/`), one generic repository with idempotent create, optimistic-concurrency update and soft delete. |
| `src/ai` | Optional model routing with timeout, fallback, schema validation and grounding checks. Every route is `candidate` until its live eval passes. |
| `src/server` | HTTP handlers for every entity and the day summary, Better Auth sign-in, one response envelope. |
| `src/ui` | Responsive screens and the typed API client. Reaches the backend only over HTTP. |

`npm run deps:check` fails the build if any import points the wrong way.

## Quality gates

| Gate | Result |
| --- | --- |
| Unit and functional tests (Vitest, real Postgres via PGlite) | 302 passing, 97.8% statements, coverage gates at 90/90/85/90 |
| Offline evals (food, workout and coaching graders, no keys) | 17 / 17 |
| End-to-end journey (headless Chromium, 375 and 1280 px, dark and light) | sign up → targets → ranked split + warp → calculator meal → workout with autopilot → Today brief + Progress |
| Typecheck, module boundaries, dead code (knip) | clean |
| CI | [`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs typecheck, boundaries, dead code, tests, offline evals and the production build on every push and PR |

## Quick start

You need Node 22 and a Postgres database. No API keys.

```bash
# 1. Install
npm install

# 2. Configure: set DATABASE_URL and a secret, then create the tables
cp .env.example .env
sed -i.bak "s|^BETTER_AUTH_SECRET=.*|BETTER_AUTH_SECRET=$(openssl rand -base64 32)|" .env
npm run db:migrate

# 3. Run
npm run build && npm start     # or: npm run dev
```

Open http://localhost:3000 and create an account.

**Or with Docker** (Postgres included):

```bash
BETTER_AUTH_SECRET=$(openssl rand -base64 32) docker compose up --build
```

Deploying to Vercel, a VPS or any container host: [docs/deploy.md](docs/deploy.md).

## Commands

| Command | What it does |
| --- | --- |
| `npm run check` | Typecheck, module boundaries, dead code, tests with coverage |
| `npm run eval:offline` | Offline eval graders |
| `npm run e2e` | Full user journey in headless Chromium against a running server (`E2E_BASE`, `E2E_ONLY=mobile/dark`) |
| `npm run eval` | Live model evals; needs keys and costs cents |
| `npm run db:generate` / `db:migrate` | Create / apply Drizzle migrations |

## API

`/api/v1/{entity}` (GET list with `?from=&to=`, POST create) and `/api/v1/{entity}/{id}` (GET, PATCH with
`{ version, data }`, DELETE with `?version=`). Entities: `profile`, `targets`, `exercises`, `habits`, `workouts`,
`meals`, `weights`, `habitLogs`, `foods`, `plans`. `/api/v1/day/{YYYY-MM-DD}` returns the derived day summary.
Responses are `{ data, warnings? }` or `{ error }`.

## Privacy and sign-in

Email and password with [Better Auth](https://www.better-auth.com). Users, sessions and password hashes live in
your Postgres; the session is an httpOnly, SameSite=Lax cookie. Sign-in is rate-limited per IP; set
`AUTH_IP_HEADER` to a header your host overwrites. Deleting an account deletes every record it owns.

The optional assistants (fill a meal or workout from text, coach tips) turn on only when you add a model key. Their
results are drafts you confirm, and nutrient numbers only ever come from the food database. Model research:
[docs/ai-routing.md](docs/ai-routing.md).

## Not built yet

- Email verification and password reset (need an email service).
- Live eval runs for the assistant routes, which stay `candidate` until then.
