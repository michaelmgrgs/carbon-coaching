import { apiUser, fail, ok } from "@/lib/api";
import { getAthleteDetail } from "@/lib/services/athletes";

/** One athlete's profile, plans, recent sessions, best lifts and badges — what Claude reads before writing the next block. */
export async function GET(_: Request, ctx: RouteContext<"/api/v1/coach/athletes/[id]">) {
  const coach = await apiUser("coach");
  if (coach instanceof Response) return coach;
  const { id } = await ctx.params;
  const d = await getAthleteDetail(id);
  if (!d) return fail("Athlete not found", 404);
  const { passwordHash: _ph, ...user } = d.user;
  return ok({ ...d, user });
}
