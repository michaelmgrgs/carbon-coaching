# Program JSON format

This is what Claude (the `athlete-coach` agent) writes and pushes with
`npm run push-program -- <file.json>`. The server checks it against
`src/lib/validation/program-import.ts` — keep the two in sync.

Full example: [`examples/sample-program.json`](../examples/sample-program.json).

## Program

| Field | Required | Notes |
|---|---|---|
| `athleteEmail` | yes | Must already have an athlete account (coach creates it in the dashboard). |
| `title` | yes | e.g. "HYROX Block 1 — Base" |
| `startDate` | yes | `YYYY-MM-DD`. Day 1 of week 1 falls on this date. |
| `weeks` | yes | 1–52 |
| `workouts` | yes | List of workouts (below) |
| `goal`, `notes` | no | `notes` is shown to the athlete at the top of the plan |
| `delivery` | no | `online` (default) or `onground` |
| `status` | no | `draft` (default — coach reviews and publishes) or `active` |

## Workout

| Field | Required | Notes |
|---|---|---|
| `week` | yes | 1 … `weeks` |
| `day` | yes | 1–7. Date = startDate + (week−1)×7 + (day−1). One workout per week/day. |
| `title` | yes | |
| `blocks` | yes | 1–12 blocks, in order |
| `notes`, `estMinutes` | no | |

## Block

| Field | Required | Notes |
|---|---|---|
| `title` | yes | "Strength", "Engine", "Core"… |
| `type` | no | `warmup`, `strength` (default), `skill`, `conditioning`, `accessory`, `core`, `cooldown` |
| `format` | no | Free text: "EMOM 12", "AMRAP 16", "5 rounds for time", "Every 2:30 × 5" |
| `timeCapMin` | no | minutes |
| `scoreType` | no | What the athlete records for the block: `none` (default), `time`, `rounds_reps`, `reps`, `load`, `distance`, `calories` |
| `label` | no | Defaults to A, B, C… |
| `notes` | no | |
| `items` | yes | 1–30 exercises |

## Item (exercise)

| Field | Required | Notes |
|---|---|---|
| `movement` | yes | Name. Matched to the movement library ignoring case; new names are added automatically. Use names from `GET /api/v1/coach/movements` where possible. |
| `videoUrl` | no | Only a real demo link. Never invent one — leave it out and the coach fills it in. |
| `sets` | no | Athletes get one weight × reps row per set when the block is `strength`/`accessory` or a load is given. |
| `reps` | no | Text: "5", "8-10", "max", "400m", "45s", "20 cal" |
| `loadType` | no | `none` (default), `kg`, `percent_1rm`, `rpe`, `bodyweight` |
| `loadValue` | no | number (75 → "75% 1RM", 8 → "RPE 8") |
| `restSec`, `tempo`, `scale`, `notes` | no | `scale` = the easier option |

## API

`POST /api/v1/coach/programs/import` with `Authorization: Bearer <API key>`.
Add `?dryRun=1` to validate without saving. Errors come back as `422` with
`details: [{ path, message }]`.

Other coach endpoints Claude can read before programming:
- `GET /api/v1/coach/athletes` — everyone, with plan progress and compliance
- `GET /api/v1/coach/athletes/{id}` — profile, recent sessions with every set, best lifts, badges
- `GET /api/v1/coach/movements` — the movement library
