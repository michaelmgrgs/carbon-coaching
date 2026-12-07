import { apiUser, ok } from "@/lib/api";
import { getPlannedWorkouts, summarize } from "@/lib/services/stats";
import { getBestLifts } from "@/lib/services/logging";
import { getAthleteMilestones, MILESTONES } from "@/lib/services/milestones";

export async function GET() {
  const user = await apiUser("athlete");
  if (user instanceof Response) return user;
  const planned = (await getPlannedWorkouts([user.id])).get(user.id) ?? [];
  const [lifts, earned] = await Promise.all([getBestLifts(user.id), getAthleteMilestones(user.id)]);
  return ok({ stats: summarize(planned), lifts, badges: { all: MILESTONES, earned } });
}
