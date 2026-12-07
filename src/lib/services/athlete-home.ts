import { addDays, todayISO } from "@/lib/dates";
import { getCurrentProgram } from "./programs";
import { getPlannedWorkouts, programProgress, summarize } from "./stats";
import { getAthleteMilestones, MILESTONE_BY_CODE } from "./milestones";

/** Everything the athlete's Today screen (and the mobile API) needs. */
export async function getAthleteHome(athleteId: string) {
  const today = todayISO();
  const program = await getCurrentProgram(athleteId);
  const planned = (await getPlannedWorkouts([athleteId], today)).get(athleteId) ?? [];
  const mine = program ? planned.filter((p) => p.programId === program.id) : [];
  const todays = mine.find((p) => p.date === today) ?? null;
  const yesterday = mine.find((p) => p.date === addDays(today, -1) && p.status === "pending") ?? null;
  const next = mine.find((p) => p.date > today && p.status !== "done") ?? null;
  const progress = program ? programProgress(planned, program, today) : null;
  const thisWeek = progress ? mine.filter((p) => p.week === progress.currentWeek) : [];
  const milestones = await getAthleteMilestones(athleteId);
  const unseen = milestones
    .filter((m) => !m.seen)
    .map((m) => ({ id: m.id, ...MILESTONE_BY_CODE.get(m.code)! }))
    .filter((m) => m.title);
  return {
    today,
    program,
    todays,
    yesterday,
    next,
    progress,
    thisWeek,
    stats: summarize(planned),
    badgeCount: milestones.length,
    unseen,
  };
}
