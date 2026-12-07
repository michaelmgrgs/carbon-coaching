# Carbon Coaching — athlete platform

A standalone web platform for personal coaching (separate from the Carbon gym
app and its backend). Works on phones and desktops.

- **Coaches**: add athletes, build plans (or receive them from Claude as drafts),
  keep a movement library with demo links, and follow every athlete on a dashboard:
  workouts done, days trained, streaks, compliance and red flags.
- **Athletes**: today's workout, a "Demo" link on every exercise, weight × reps
  logging with last session's numbers, scores, effort (RPE), notes, personal
  records and badges.
- **Claude**: the `athlete-coach` agent writes plans as JSON and pushes them
  through the API ([docs/PROGRAM_FORMAT.md](docs/PROGRAM_FORMAT.md)).
- **Future mobile app**: everything is also available as a JSON API under
  `/api/v1` with Bearer-token login, so an Expo app can be added later.

## Stack

Next.js 16 (App Router, TypeScript) · Tailwind CSS 4 · PostgreSQL ·
Drizzle ORM · JWT sessions (jose) · bcrypt · zod.

## Run it locally

```bash
npm install
npm run db:start        # local Postgres on port 5433, data in .pgdata/
npm run db:migrate
npm run db:seed         # test coach + athlete, movement library, demo plan, API key
npm run dev             # http://localhost:3000
```

Test sign-in details are in `.env.local` (`SEED_*` lines). `.env.local` is never committed.

## Useful commands

| Command | What it does |
|---|---|
| `npm run push-program -- file.json [--dry-run]` | Send a plan to the platform (lands as a draft) |
| `npm run db:generate` | Create a migration after changing `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations |
| `npm run typecheck` | Type-check |
| `npm run db:stop` | Stop the local database |

## Layout

```
src/app/coach/…        coach dashboard (athletes, programs, movements, Claude & API)
src/app/app/…          athlete screens (today, plan, workout logging, progress, account)
src/app/api/v1/…       JSON API (mobile app + Claude)
src/lib/services/…     business logic shared by pages and API
src/db/schema.ts       database tables
drizzle/               migrations
scripts/               seed + push-program
```

## Rules the platform follows

- A workout planned for day D still counts if done on D+1; after that it's "missed".
- Streak = planned workouts completed in a row (rest days never break it).
- Red flag = 3+ planned workouts missed in a row (amber at 2).
- PRs compare each session with earlier sessions at the same rep count; the first
  time a lift is logged is a baseline, not a PR.
- Badges are never taken away.

## Deploying (later)

Any Node host works (Vercel, DigitalOcean App Platform, Render) with a managed
Postgres (e.g. Neon). Set `DATABASE_URL`, `AUTH_SECRET` (`openssl rand -hex 32`)
and `APP_TIMEZONE` (default `Africa/Cairo`), run `npm run db:migrate`, then create
the first coach account.
