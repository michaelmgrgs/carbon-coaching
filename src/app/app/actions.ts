"use server";

import { revalidatePath } from "next/cache";
import { requireAthlete } from "@/lib/auth";
import { LogError, saveWorkoutLog } from "@/lib/services/logging";
import { markMilestonesSeen } from "@/lib/services/milestones";
import { workoutLogSchema } from "@/lib/validation/program-import";

export type LogResult =
  | { ok: true; newPRs: { movement: string; reps: number; weightKg: number }[]; newMilestones: { code: string; title: string; description: string; icon: string }[] }
  | { ok: false; error: string };

export async function logWorkoutAction(workoutId: string, input: unknown): Promise<LogResult> {
  const athlete = await requireAthlete();
  const parsed = workoutLogSchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      error: parsed.error.issues.some((i) => i.path[0] === "rpe")
        ? "Rate how hard the session was (1–10) before finishing."
        : "Some numbers look wrong. Check your entries.",
    };
  try {
    const r = await saveWorkoutLog(athlete.id, workoutId, parsed.data);
    await markMilestonesSeen(athlete.id, r.newMilestones.map((m) => m.id));
    revalidatePath("/", "layout");
    return {
      ok: true,
      newPRs: r.newPRs,
      newMilestones: r.newMilestones.map(({ code, title, description, icon }) => ({ code, title, description, icon })),
    };
  } catch (e) {
    if (e instanceof LogError) return { ok: false, error: e.message };
    throw e;
  }
}

export async function dismissBadgesAction(form: FormData) {
  const athlete = await requireAthlete();
  const ids = String(form.get("ids") ?? "").split(",").filter(Boolean);
  await markMilestonesSeen(athlete.id, ids);
  revalidatePath("/", "layout");
}
