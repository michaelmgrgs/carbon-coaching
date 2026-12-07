import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { todayISO } from "@/lib/dates";
import { getPlannedWorkouts, programProgress, summarize } from "./stats";
import { getBestLifts } from "./logging";
import { getAthleteMilestones } from "./milestones";

/** Recent workout logs with every set and score, newest first. */
export async function getRecentLogs(athleteId: string, limit = 20) {
  const logs = await db
    .select({ log: schema.workoutLogs, workout: schema.workouts, program: schema.programs })
    .from(schema.workoutLogs)
    .innerJoin(schema.workouts, eq(schema.workoutLogs.workoutId, schema.workouts.id))
    .innerJoin(schema.programs, eq(schema.workouts.programId, schema.programs.id))
    .where(eq(schema.workoutLogs.athleteId, athleteId))
    .orderBy(desc(schema.workoutLogs.trainedOn), desc(schema.workoutLogs.completedAt))
    .limit(limit);
  const ids = logs.map((l) => l.log.id);
  const sets = ids.length
    ? await db
        .select({ set: schema.setLogs, movement: schema.movements, item: schema.blockItems })
        .from(schema.setLogs)
        .innerJoin(schema.blockItems, eq(schema.setLogs.blockItemId, schema.blockItems.id))
        .innerJoin(schema.movements, eq(schema.blockItems.movementId, schema.movements.id))
        .where(inArray(schema.setLogs.workoutLogId, ids))
        .orderBy(asc(schema.blockItems.position), asc(schema.setLogs.setNumber))
    : [];
  const scores = ids.length
    ? await db
        .select({ score: schema.blockScores, block: schema.workoutBlocks })
        .from(schema.blockScores)
        .innerJoin(schema.workoutBlocks, eq(schema.blockScores.blockId, schema.workoutBlocks.id))
        .where(inArray(schema.blockScores.workoutLogId, ids))
    : [];
  return logs.map((l) => {
    const mySets = sets.filter((s) => s.set.workoutLogId === l.log.id);
    const byMovement = new Map<string, { name: string; sets: { weightKg: number | null; reps: number | null }[] }>();
    for (const s of mySets) {
      const key = s.item.id;
      const entry = byMovement.get(key) ?? { name: s.movement.name, sets: [] };
      entry.sets.push({ weightKg: s.set.weightKg, reps: s.set.reps });
      byMovement.set(key, entry);
    }
    return {
      ...l,
      lifts: [...byMovement.values()],
      scores: scores
        .filter((s) => s.score.workoutLogId === l.log.id)
        .map((s) => ({ block: s.block.title, label: s.block.label, score: s.score.score, scaled: s.score.scaled })),
    };
  });
}

export async function getAthleteDetail(athleteId: string) {
  const user = await db.query.users.findFirst({
    where: and(eq(schema.users.id, athleteId), eq(schema.users.role, "athlete")),
  });
  if (!user) return null;
  const today = todayISO();
  const profile = await db.query.athleteProfiles.findFirst({ where: eq(schema.athleteProfiles.userId, athleteId) });
  const programs = await db
    .select()
    .from(schema.programs)
    .where(eq(schema.programs.athleteId, athleteId))
    .orderBy(desc(schema.programs.startDate));
  const planned = (await getPlannedWorkouts([athleteId], today)).get(athleteId) ?? [];
  const active = programs.find((p) => p.status === "active") ?? null;
  const [recent, lifts, milestones] = await Promise.all([
    getRecentLogs(athleteId),
    getBestLifts(athleteId),
    getAthleteMilestones(athleteId),
  ]);
  return {
    user,
    profile: profile ?? null,
    programs,
    active,
    planned,
    activePlanned: active ? planned.filter((p) => p.programId === active.id) : [],
    progress: active ? programProgress(planned, active, today) : null,
    stats: summarize(planned),
    recent,
    lifts,
    milestones,
    today,
  };
}
