/**
 * Local test data: a coach, a demo athlete, a starter movement library,
 * an API key for Claude (saved to .env.local) and a demo plan with a few logs.
 * Run: npm run db:seed   (safe to re-run: skips what already exists)
 */
import { config } from "dotenv";
config({ path: process.env.ENV_FILE ?? ".env.local" });

import { readFileSync, writeFileSync } from "node:fs";
import { eq } from "drizzle-orm";

const MOVEMENTS: [string, string][] = [
  ["Back Squat", "Squat"], ["Front Squat", "Squat"], ["Overhead Squat", "Squat"], ["Goblet Squat", "Squat"],
  ["Walking Lunge", "Squat"], ["Sandbag Lunge", "Squat"], ["Bulgarian Split Squat", "Squat"], ["Box Step-up", "Squat"],
  ["Deadlift", "Hinge"], ["Romanian Deadlift", "Hinge"], ["Sumo Deadlift", "Hinge"], ["Hip Thrust", "Hinge"], ["Kettlebell Swing", "Hinge"], ["Good Morning", "Hinge"],
  ["Power Clean", "Olympic"], ["Squat Clean", "Olympic"], ["Hang Power Clean", "Olympic"], ["Power Snatch", "Olympic"], ["Squat Snatch", "Olympic"], ["Clean and Jerk", "Olympic"], ["Push Jerk", "Olympic"], ["Split Jerk", "Olympic"], ["Thruster", "Olympic"],
  ["Strict Press", "Press"], ["Push Press", "Press"], ["Bench Press", "Press"], ["Incline Dumbbell Press", "Press"], ["Dumbbell Shoulder Press", "Press"], ["Push-up", "Press"], ["Ring Dip", "Press"], ["Handstand Push-up", "Press"],
  ["Pull-up", "Pull"], ["Chest-to-Bar Pull-up", "Pull"], ["Bar Muscle-up", "Pull"], ["Ring Muscle-up", "Pull"], ["Ring Row", "Pull"], ["Barbell Row", "Pull"], ["Dumbbell Row", "Pull"], ["Lat Pulldown", "Pull"], ["Rope Climb", "Pull"],
  ["Toes-to-Bar", "Core"], ["Plank", "Core"], ["Hollow Rock", "Core"], ["GHD Sit-up", "Core"], ["V-up", "Core"], ["Russian Twist", "Core"], ["Dead Bug", "Core"],
  ["Run", "Engine"], ["Row", "Engine"], ["SkiErg", "Engine"], ["Assault Bike", "Engine"], ["Double-under", "Engine"], ["Burpee", "Engine"], ["Burpee Broad Jump", "Engine"], ["Box Jump", "Engine"], ["Wall Ball", "Engine"],
  ["Sled Push", "Engine"], ["Sled Pull", "Engine"], ["Farmer Carry", "Carry"],
  ["Barbell Curl", "Bodybuilding"], ["Triceps Pushdown", "Bodybuilding"], ["Lateral Raise", "Bodybuilding"], ["Leg Press", "Bodybuilding"], ["Leg Curl", "Bodybuilding"], ["Leg Extension", "Bodybuilding"], ["Calf Raise", "Bodybuilding"], ["Face Pull", "Bodybuilding"],
];

async function main() {
  if (!/localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL ?? "")) {
    throw new Error("Seed only runs on a local database: it creates test accounts and demo data.");
  }
  const { db, schema } = await import("../src/db");
  const { hashPassword, generateApiKey } = await import("../src/lib/auth");
  const { ensureMovements, importProgram } = await import("../src/lib/services/programs");
  const { saveWorkoutLog } = await import("../src/lib/services/logging");
  const { programImportSchema } = await import("../src/lib/validation/program-import");
  const { addDays, todayISO } = await import("../src/lib/dates");

  const need = (k: string) => {
    const v = process.env[k];
    if (!v) throw new Error(`${k} missing in .env.local`);
    return v;
  };

  // Coach
  const coachEmail = need("SEED_COACH_EMAIL").toLowerCase();
  let coach = await db.query.users.findFirst({ where: eq(schema.users.email, coachEmail) });
  if (!coach) {
    [coach] = await db
      .insert(schema.users)
      .values({ email: coachEmail, name: "Head Coach", role: "coach", passwordHash: await hashPassword(need("SEED_COACH_PASSWORD")) })
      .returning();
    console.log(`✓ coach ${coachEmail}`);
  }

  // Athlete
  const athleteEmail = need("SEED_ATHLETE_EMAIL").toLowerCase();
  let athlete = await db.query.users.findFirst({ where: eq(schema.users.email, athleteEmail) });
  if (!athlete) {
    [athlete] = await db
      .insert(schema.users)
      .values({ email: athleteEmail, name: "Demo Athlete", role: "athlete", coachId: coach.id, passwordHash: await hashPassword(need("SEED_ATHLETE_PASSWORD")) })
      .returning();
    await db.insert(schema.athleteProfiles).values({ userId: athlete.id, goal: "First HYROX", delivery: "online", bodyweightKg: 80 });
    console.log(`✓ athlete ${athleteEmail}`);
  }

  // Movement library (demo links are left empty on purpose: add real ones in the dashboard)
  await ensureMovements(db, MOVEMENTS.map(([name, category]) => ({ name, category })));
  console.log(`✓ ${MOVEMENTS.length} movements`);

  // API key for Claude → .env.local
  const env = readFileSync(".env.local", "utf8");
  if (/^PLATFORM_API_KEY=\s*$/m.test(env)) {
    const { key, prefix, hash } = generateApiKey();
    await db.insert(schema.apiKeys).values({ coachId: coach.id, name: "Claude (local)", prefix, keyHash: hash });
    writeFileSync(".env.local", env.replace(/^PLATFORM_API_KEY=\s*$/m, `PLATFORM_API_KEY=${key}`));
    console.log("✓ API key saved to .env.local");
  }

  // Demo plan: started 9 days ago, with the first sessions logged.
  const existing = await db.query.programs.findFirst({ where: eq(schema.programs.athleteId, athlete.id) });
  if (!existing) {
    const raw = JSON.parse(readFileSync("examples/sample-program.json", "utf8"));
    raw.athleteEmail = athleteEmail;
    raw.startDate = addDays(todayISO(), -9);
    const input = programImportSchema.parse(raw);
    const { programId } = await importProgram(coach.id, input, { source: "seed" });
    const workouts = await db.select().from(schema.workouts).where(eq(schema.workouts.programId, programId!));
    const tree = (await import("../src/lib/services/programs")).loadWorkoutTrees;
    const blocks = await tree(workouts.map((w) => w.id));
    const w1 = workouts.filter((w) => w.week === 1).sort((a, b) => a.day - b.day);
    for (const [i, w] of w1.entries()) {
      const sets = (blocks.get(w.id) ?? []).flatMap((b) =>
        b.items
          .filter((it) => it.sets && /^\d+(-\d+)?$/.test(it.reps ?? "") && (it.loadType !== "none" || b.type === "strength" || b.type === "accessory"))
          .flatMap((it) =>
            Array.from({ length: it.sets! }, (_, s) => ({
              itemId: it.id,
              setNumber: s + 1,
              weightKg: it.movement.name === "Back Squat" ? 80 + s * 2.5 : it.movement.name === "Strict Press" ? 40 : 30,
              reps: Number(it.reps?.match(/\d+/)?.[0] ?? 5),
            })),
          ),
      );
      const scored = (blocks.get(w.id) ?? []).filter((b) => b.scoreType !== "none");
      await saveWorkoutLog(athlete.id, w.id, {
        trainedOn: addDays(raw.startDate, (w.day - 1)),
        rpe: 7 + (i % 2),
        durationMin: 55,
        notes: i === 0 ? "Felt strong, squats moved well." : undefined,
        sets,
        scores: scored.map((b) => ({ blockId: b.id, score: b.scoreType === "time" ? "14:20" : "5+12", scaled: false })),
      });
    }
    console.log("✓ demo plan with logged sessions");
  }

  console.log("\nDone. Sign-in details are in .env.local (SEED_* lines).");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
