import { apiUser, fail, ok } from "@/lib/api";
import { getCurrentProgram, getProgramTree } from "@/lib/services/programs";
import { getPlannedWorkouts } from "@/lib/services/stats";

/** The athlete's active program with every workout, block and exercise. */
export async function GET() {
  const user = await apiUser("athlete");
  if (user instanceof Response) return user;
  const program = await getCurrentProgram(user.id);
  if (!program) return fail("No active program", 404);
  const tree = await getProgramTree(program.id);
  const planned = (await getPlannedWorkouts([user.id])).get(user.id) ?? [];
  const status = new Map(planned.map((p) => [p.workoutId, p.status]));
  return ok({
    program: tree!.program,
    workouts: tree!.workouts.map((w) => ({ ...w, status: status.get(w.id) ?? "pending" })),
  });
}
