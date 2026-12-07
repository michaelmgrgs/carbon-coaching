import { and, asc, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { todayISO } from "@/lib/dates";
import type { WorkoutLogInput } from "@/lib/validation/program-import";
import { getAthleteWorkout } from "./programs";
import { evaluateMilestones } from "./milestones";

export class LogError extends Error {}

/**
 * Save (or re-save) an athlete's log for one workout, then refresh their
 * personal records and badges. Returns new PRs and newly unlocked badges.
 */
export async function saveWorkoutLog(athleteId: string, workoutId: string, input: WorkoutLogInput) {
  const data = await getAthleteWorkout(athleteId, workoutId);
  if (!data) throw new LogError("Workout not found");

  const items = new Map(data.blocks.flatMap((b) => b.items.map((i) => [i.id, i])));
  const blockIds = new Set(data.blocks.map((b) => b.id));
  for (const s of input.sets) if (!items.has(s.itemId)) throw new LogError("Set for an unknown exercise");
  for (const s of input.scores) if (!blockIds.has(s.blockId)) throw new LogError("Score for an unknown block");

  const trainedOn = input.trainedOn && input.trainedOn <= todayISO() ? input.trainedOn : todayISO();
  const sets = input.sets.filter((s) => s.weightKg != null || s.reps != null);

  const logId = await db.transaction(async (tx) => {
    const values = {
      athleteId,
      workoutId,
      trainedOn,
      rpe: input.rpe ?? null,
      durationMin: input.durationMin ?? null,
      notes: input.notes?.trim() || null,
      completedAt: new Date(),
    };
    const [log] = await tx
      .insert(schema.workoutLogs)
      .values(values)
      .onConflictDoUpdate({
        target: [schema.workoutLogs.athleteId, schema.workoutLogs.workoutId],
        set: { ...values, completedAt: data.log?.completedAt ?? new Date() },
      })
      .returning();
    await tx.delete(schema.setLogs).where(eq(schema.setLogs.workoutLogId, log.id));
    await tx.delete(schema.blockScores).where(eq(schema.blockScores.workoutLogId, log.id));
    if (sets.length) {
      await tx.insert(schema.setLogs).values(
        sets.map((s) => ({
          workoutLogId: log.id,
          blockItemId: s.itemId,
          setNumber: s.setNumber,
          weightKg: s.weightKg ?? null,
          reps: s.reps ?? null,
        })),
      );
    }
    if (input.scores.length) {
      await tx.insert(schema.blockScores).values(
        input.scores.map((s) => ({ workoutLogId: log.id, blockId: s.blockId, score: s.score, scaled: s.scaled })),
      );
    }
    return log.id;
  });

  const movementIds = [...new Set(data.blocks.flatMap((b) => b.items.map((i) => i.movementId)))];
  await rebuildPersonalRecords(athleteId, movementIds);

  const newPRs = await db
    .select({ pr: schema.personalRecords, movement: schema.movements })
    .from(schema.personalRecords)
    .innerJoin(schema.setLogs, eq(schema.personalRecords.setLogId, schema.setLogs.id))
    .innerJoin(schema.movements, eq(schema.personalRecords.movementId, schema.movements.id))
    .where(and(eq(schema.setLogs.workoutLogId, logId), eq(schema.personalRecords.isBaseline, false)));

  const newMilestones = await evaluateMilestones(athleteId, { justLoggedOn: trainedOn });

  return {
    logId,
    trainedOn,
    newPRs: newPRs.map((r) => ({ movement: r.movement.name, reps: r.pr.reps, weightKg: r.pr.weightKg })),
    newMilestones,
  };
}

/**
 * Recompute PR history for these movements from every logged set, so edits
 * and deletions stay correct. First lift at a rep count = baseline;
 * any later heavier lift at that rep count = PR.
 */
export async function rebuildPersonalRecords(athleteId: string, movementIds: string[]) {
  if (movementIds.length === 0) return;
  const rows = await db
    .select({
      setId: schema.setLogs.id,
      logId: schema.workoutLogs.id,
      movementId: schema.blockItems.movementId,
      weightKg: schema.setLogs.weightKg,
      reps: schema.setLogs.reps,
      trainedOn: schema.workoutLogs.trainedOn,
    })
    .from(schema.setLogs)
    .innerJoin(schema.workoutLogs, eq(schema.setLogs.workoutLogId, schema.workoutLogs.id))
    .innerJoin(schema.blockItems, eq(schema.setLogs.blockItemId, schema.blockItems.id))
    .where(and(eq(schema.workoutLogs.athleteId, athleteId), inArray(schema.blockItems.movementId, movementIds)))
    .orderBy(asc(schema.workoutLogs.trainedOn), asc(schema.workoutLogs.completedAt), asc(schema.setLogs.setNumber));

  // Heaviest set per movement + rep count within each session (rows are in session order).
  type Top = { setId: string; movementId: string; reps: number; weightKg: number; trainedOn: string };
  const sessions: Map<string, Top>[] = [];
  let currentLog: string | null = null;
  for (const r of rows) {
    if (r.logId !== currentLog) {
      sessions.push(new Map());
      currentLog = r.logId;
    }
    if (r.weightKg == null || !r.reps || r.weightKg <= 0) continue;
    const key = `${r.movementId}:${r.reps}`;
    const session = sessions[sessions.length - 1];
    const cur = session.get(key);
    if (!cur || r.weightKg > cur.weightKg) {
      session.set(key, { setId: r.setId, movementId: r.movementId, reps: r.reps, weightKg: r.weightKg, trainedOn: r.trainedOn });
    }
  }

  // Compare each session only against earlier sessions.
  const best = new Map<string, number>();
  const records: (typeof schema.personalRecords.$inferInsert)[] = [];
  for (const session of sessions) {
    for (const [key, top] of session) {
      const prev = best.get(key);
      if (prev !== undefined && top.weightKg <= prev) continue;
      best.set(key, top.weightKg);
      records.push({
        athleteId,
        movementId: top.movementId,
        reps: top.reps,
        weightKg: top.weightKg,
        isBaseline: prev === undefined,
        setLogId: top.setId,
        achievedOn: top.trainedOn,
      });
    }
  }
  await db.transaction(async (tx) => {
    await tx
      .delete(schema.personalRecords)
      .where(
        and(
          eq(schema.personalRecords.athleteId, athleteId),
          inArray(schema.personalRecords.movementId, movementIds),
        ),
      );
    if (records.length) await tx.insert(schema.personalRecords).values(records);
  });
}

/** Current best per movement and rep count, for the progress page. */
export async function getBestLifts(athleteId: string) {
  const rows = await db
    .select({ pr: schema.personalRecords, movement: schema.movements })
    .from(schema.personalRecords)
    .innerJoin(schema.movements, eq(schema.personalRecords.movementId, schema.movements.id))
    .where(eq(schema.personalRecords.athleteId, athleteId))
    .orderBy(asc(schema.movements.name), asc(schema.personalRecords.reps));
  const best = new Map<string, (typeof rows)[number]>();
  for (const r of rows) {
    const key = `${r.movement.id}:${r.pr.reps}`;
    const cur = best.get(key);
    if (!cur || r.pr.weightKg > cur.pr.weightKg) best.set(key, r);
  }
  const prHistory = rows.filter((r) => !r.pr.isBaseline).sort((a, b) => b.pr.achievedOn.localeCompare(a.pr.achievedOn));
  return { best: [...best.values()], prHistory };
}
