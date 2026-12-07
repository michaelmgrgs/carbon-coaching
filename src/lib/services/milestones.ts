import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { diffDays, todayISO } from "@/lib/dates";
import { getPlannedWorkouts, summarize } from "./stats";

export type MilestoneDef = {
  code: string;
  title: string;
  description: string;
  icon: string;
  group: "Consistency" | "Streaks" | "Plan" | "Strength" | "Comeback";
  /** "program" badges can be earned once per program. */
  perProgram?: boolean;
};

export const MILESTONES: MilestoneDef[] = [
  { code: "first_workout", title: "First Rep", description: "Logged your first workout", icon: "🎯", group: "Consistency" },
  { code: "workouts_10", title: "Ten Down", description: "10 workouts completed", icon: "🔟", group: "Consistency" },
  { code: "workouts_25", title: "Quarter Century", description: "25 workouts completed", icon: "💪", group: "Consistency" },
  { code: "workouts_50", title: "Fifty Strong", description: "50 workouts completed", icon: "🏅", group: "Consistency" },
  { code: "workouts_100", title: "Century Club", description: "100 workouts completed", icon: "💯", group: "Consistency" },
  { code: "full_week", title: "Full Week", description: "Finished every workout in a training week", icon: "📅", group: "Consistency" },
  { code: "streak_3", title: "On a Roll", description: "3 planned workouts in a row", icon: "🔥", group: "Streaks" },
  { code: "streak_7", title: "Locked In", description: "7 planned workouts in a row", icon: "⚡", group: "Streaks" },
  { code: "streak_14", title: "Unstoppable", description: "14 planned workouts in a row", icon: "🚀", group: "Streaks" },
  { code: "streak_30", title: "Iron Habit", description: "30 planned workouts in a row", icon: "🏆", group: "Streaks" },
  { code: "plan_25", title: "Quarter Way", description: "25% of a plan done", icon: "🟥", group: "Plan", perProgram: true },
  { code: "plan_50", title: "Halfway There", description: "50% of a plan done", icon: "🌗", group: "Plan", perProgram: true },
  { code: "plan_75", title: "Final Stretch", description: "75% of a plan done", icon: "🏁", group: "Plan", perProgram: true },
  { code: "plan_100", title: "Plan Crushed", description: "Every workout of a plan done", icon: "👑", group: "Plan", perProgram: true },
  { code: "first_pr", title: "New PR", description: "Beat a previous best lift", icon: "📈", group: "Strength" },
  { code: "pr_5", title: "PR Hunter", description: "5 personal records", icon: "🎖️", group: "Strength" },
  { code: "pr_10", title: "Record Breaker", description: "10 personal records", icon: "🥇", group: "Strength" },
  { code: "bw_squat", title: "Bodyweight Squat", description: "Back squat your bodyweight", icon: "🏋️", group: "Strength" },
  { code: "deadlift_1_5x", title: "1.5× Deadlift", description: "Deadlift 1.5× your bodyweight", icon: "🦍", group: "Strength" },
  { code: "comeback", title: "Comeback", description: "Back training after 7+ days off", icon: "🔄", group: "Comeback" },
];

export const MILESTONE_BY_CODE = new Map(MILESTONES.map((m) => [m.code, m]));

/**
 * Check every rule for an athlete and record newly earned badges.
 * Badges are never removed. Returns the ones unlocked by this call.
 */
export async function evaluateMilestones(athleteId: string, opts: { justLoggedOn?: string } = {}) {
  const today = todayISO();
  const planned = (await getPlannedWorkouts([athleteId], today)).get(athleteId) ?? [];
  const stats = summarize(planned);
  const earned: { code: string; scope: string }[] = [];
  const add = (code: string, scope = "") => earned.push({ code, scope });

  const logs = await db
    .select({ trainedOn: schema.workoutLogs.trainedOn })
    .from(schema.workoutLogs)
    .where(eq(schema.workoutLogs.athleteId, athleteId));
  const total = logs.length;
  if (total >= 1) add("first_workout");
  for (const n of [10, 25, 50, 100]) if (total >= n) add(`workouts_${n}`);
  for (const n of [3, 7, 14, 30]) if (stats.bestStreak >= n) add(`streak_${n}`);

  // Per-program progress and full weeks.
  const byProgram = new Map<string, typeof planned>();
  for (const p of planned) byProgram.set(p.programId, [...(byProgram.get(p.programId) ?? []), p]);
  for (const [programId, list] of byProgram) {
    const pct = (list.filter((p) => p.status === "done").length / list.length) * 100;
    for (const n of [25, 50, 75, 100]) if (pct >= n) add(`plan_${n}`, programId);
    const weeks = new Map<number, boolean>();
    for (const p of list) weeks.set(p.week, (weeks.get(p.week) ?? true) && p.status === "done");
    if ([...weeks.values()].some(Boolean)) add("full_week");
  }

  // Strength.
  const prs = await db
    .select({
      weightKg: schema.personalRecords.weightKg,
      reps: schema.personalRecords.reps,
      isBaseline: schema.personalRecords.isBaseline,
      slug: schema.movements.slug,
    })
    .from(schema.personalRecords)
    .innerJoin(schema.movements, eq(schema.personalRecords.movementId, schema.movements.id))
    .where(eq(schema.personalRecords.athleteId, athleteId));
  const prCount = prs.filter((p) => !p.isBaseline).length;
  if (prCount >= 1) add("first_pr");
  if (prCount >= 5) add("pr_5");
  if (prCount >= 10) add("pr_10");

  const profile = await db.query.athleteProfiles.findFirst({
    where: eq(schema.athleteProfiles.userId, athleteId),
  });
  const bw = profile?.bodyweightKg;
  if (bw) {
    const best = (slug: string) =>
      Math.max(0, ...prs.filter((p) => p.slug === slug && p.reps >= 1).map((p) => p.weightKg));
    if (best("back squat") >= bw) add("bw_squat");
    if (best("deadlift") >= bw * 1.5) add("deadlift_1_5x");
  }

  // Comeback: this session came 7+ days after the previous one.
  if (opts.justLoggedOn) {
    const before = logs
      .map((l) => l.trainedOn)
      .filter((d) => d < opts.justLoggedOn!)
      .sort()
      .at(-1);
    if (before && diffDays(before, opts.justLoggedOn) > 7) add("comeback");
  }

  if (earned.length === 0) return [];
  const inserted = await db
    .insert(schema.athleteMilestones)
    .values(earned.map((e) => ({ athleteId, code: e.code, scope: e.scope })))
    .onConflictDoNothing()
    .returning();
  return inserted.map((r) => ({ ...MILESTONE_BY_CODE.get(r.code)!, scope: r.scope, id: r.id }));
}

export async function getAthleteMilestones(athleteId: string) {
  return db
    .select()
    .from(schema.athleteMilestones)
    .where(eq(schema.athleteMilestones.athleteId, athleteId))
    .orderBy(schema.athleteMilestones.unlockedAt);
}

export async function markMilestonesSeen(athleteId: string, ids: string[]) {
  if (ids.length === 0) return;
  await db
    .update(schema.athleteMilestones)
    .set({ seen: true })
    .where(and(eq(schema.athleteMilestones.athleteId, athleteId), inArray(schema.athleteMilestones.id, ids)));
}
