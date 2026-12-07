import { apiUser, fail, ok } from "@/lib/api";
import { getAthleteWorkout } from "@/lib/services/programs";
import { LogError, saveWorkoutLog } from "@/lib/services/logging";
import { workoutLogSchema } from "@/lib/validation/program-import";

export async function GET(_: Request, ctx: RouteContext<"/api/v1/athlete/workouts/[id]">) {
  const user = await apiUser("athlete");
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  const d = await getAthleteWorkout(user.id, id);
  if (!d) return fail("Workout not found", 404);
  return ok({ ...d, lastTime: Object.fromEntries(d.lastTime) });
}

/** Log (or re-log) a workout. Body: see workoutLogSchema. */
export async function POST(req: Request, ctx: RouteContext<"/api/v1/athlete/workouts/[id]">) {
  const user = await apiUser("athlete");
  if (user instanceof Response) return user;
  const { id } = await ctx.params;
  const parsed = workoutLogSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("Invalid log", 400, parsed.error.issues);
  try {
    return ok(await saveWorkoutLog(user.id, id, parsed.data));
  } catch (e) {
    if (e instanceof LogError) return fail(e.message, 404);
    throw e;
  }
}
