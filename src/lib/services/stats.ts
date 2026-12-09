import { and, eq, inArray, desc } from "drizzle-orm";
import { db, schema } from "@/db";
import { addDays, diffDays, todayISO } from "@/lib/dates";
import { workoutDate } from "./programs";

export type PlannedStatus = "done" | "missed" | "pending";

export type PlannedWorkout = {
  workoutId: string;
  programId: string;
  week: number;
  day: number;
  title: string;
  date: string;
  trainedOn: string | null;
  rpe: number | null;
  status: PlannedStatus;
};

/**
 * Grace rule: a workout planned for day D still counts if it is done on D+1.
 * It becomes "missed" only once D+1 has passed.
 */
export function statusFor(date: string, trainedOn: string | null, today: string): PlannedStatus {
  if (trainedOn) return "done";
  return date < addDays(today, -1) ? "missed" : "pending";
}

/** Every planned workout (active + completed programs) for these athletes, oldest first. */
export async function getPlannedWorkouts(athleteIds: string[], today = todayISO()) {
  const byAthlete = new Map<string, PlannedWorkout[]>();
  if (athleteIds.length === 0) return byAthlete;
  const rows = await db
    .select({
      athleteId: schema.programs.athleteId,
      programId: schema.programs.id,
      startDate: schema.programs.startDate,
      workoutId: schema.workouts.id,
      week: schema.workouts.week,
      day: schema.workouts.day,
      title: schema.workouts.title,
    })
    .from(schema.workouts)
    .innerJoin(schema.programs, eq(schema.workouts.programId, schema.programs.id))
    .where(
      and(
        inArray(schema.programs.athleteId, athleteIds),
        inArray(schema.programs.status, ["active", "completed"]),
      ),
    );
  const logs = await db
    .select({
      athleteId: schema.workoutLogs.athleteId,
      workoutId: schema.workoutLogs.workoutId,
      trainedOn: schema.workoutLogs.trainedOn,
      rpe: schema.workoutLogs.rpe,
    })
    .from(schema.workoutLogs)
    .where(inArray(schema.workoutLogs.athleteId, athleteIds));
  const logMap = new Map(logs.map((l) => [`${l.athleteId}:${l.workoutId}`, l]));

  for (const r of rows) {
    const date = workoutDate(r.startDate, r.week, r.day);
    const log = logMap.get(`${r.athleteId}:${r.workoutId}`);
    const trainedOn = log?.trainedOn ?? null;
    const list = byAthlete.get(r.athleteId) ?? [];
    list.push({
      workoutId: r.workoutId,
      programId: r.programId,
      week: r.week,
      day: r.day,
      title: r.title,
      date,
      trainedOn,
      rpe: log?.rpe ?? null,
      status: statusFor(date, trainedOn, today),
    });
    byAthlete.set(r.athleteId, list);
  }
  for (const list of byAthlete.values()) list.sort((a, b) => a.date.localeCompare(b.date));
  return byAthlete;
}

export function summarize(planned: PlannedWorkout[]) {
  const decided = planned.filter((p) => p.status !== "pending");
  let current = 0;
  for (let i = decided.length - 1; i >= 0; i--) {
    if (decided[i].status !== "done") break;
    current++;
  }
  let best = 0;
  let run = 0;
  for (const p of decided) {
    run = p.status === "done" ? run + 1 : 0;
    best = Math.max(best, run);
  }
  let missedInARow = 0;
  for (let i = decided.length - 1; i >= 0; i--) {
    if (decided[i].status !== "missed") break;
    missedInARow++;
  }
  const done = planned.filter((p) => p.status === "done").length;
  const missed = decided.length - done;
  const lastTrained =
    planned
      .map((p) => p.trainedOn)
      .filter((d): d is string => !!d)
      .sort()
      .at(-1) ?? null;
  return {
    currentStreak: current,
    bestStreak: best,
    missedInARow,
    done,
    missed,
    compliance: decided.length ? Math.round((done / decided.length) * 100) : null,
    lastTrained,
    flag: (missedInARow >= 3 ? "red" : missedInARow === 2 ? "amber" : "ok") as "red" | "amber" | "ok",
  };
}

export function programProgress(planned: PlannedWorkout[], program: schema.Program, today = todayISO()) {
  const mine = planned.filter((p) => p.programId === program.id);
  const done = mine.filter((p) => p.status === "done").length;
  const elapsed = diffDays(program.startDate, today);
  const currentWeek = Math.min(Math.max(Math.floor(elapsed / 7) + 1, 1), program.weeks);
  const thisWeek = mine.filter((p) => p.week === currentWeek);
  return {
    total: mine.length,
    done,
    percent: mine.length ? Math.round((done / mine.length) * 100) : 0,
    currentWeek,
    started: elapsed >= 0,
    thisWeekPlanned: thisWeek.length,
    thisWeekDone: thisWeek.filter((p) => p.status === "done").length,
  };
}

/** One row per athlete for the coach dashboard. */
export async function getCoachOverview(today = todayISO()) {
  const athletes = await db
    .select({ user: schema.users, profile: schema.athleteProfiles })
    .from(schema.users)
    .leftJoin(schema.athleteProfiles, eq(schema.athleteProfiles.userId, schema.users.id))
    .where(and(eq(schema.users.role, "athlete"), eq(schema.users.active, true)))
    .orderBy(schema.users.name);
  const ids = athletes.map((a) => a.user.id);
  const planned = await getPlannedWorkouts(ids, today);
  const programs = ids.length
    ? await db
        .select()
        .from(schema.programs)
        .where(and(inArray(schema.programs.athleteId, ids), eq(schema.programs.status, "active")))
        .orderBy(desc(schema.programs.startDate))
    : [];
  return athletes.map(({ user, profile }) => {
    const list = planned.get(user.id) ?? [];
    const program = programs.find((p) => p.athleteId === user.id) ?? null;
    return {
      athlete: user,
      profile,
      program,
      progress: program ? programProgress(list, program, today) : null,
      stats: summarize(list),
    };
  });
}
