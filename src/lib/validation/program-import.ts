import { z } from "zod";
import { isISODate } from "@/lib/dates";

/**
 * The JSON format Claude (or any coach tool) uses to push a full program.
 * Documented for humans in docs/PROGRAM_FORMAT.md — keep the two in sync.
 */
export const itemSchema = z.object({
  movement: z.string().trim().min(1).max(120),
  videoUrl: z.url().optional(),
  category: z.string().max(60).optional(),
  sets: z.number().int().min(1).max(50).optional(),
  reps: z.string().max(40).optional(),
  loadType: z.enum(["none", "kg", "percent_1rm", "rpe", "bodyweight"]).default("none"),
  loadValue: z.number().min(0).max(1000).optional(),
  restSec: z.number().int().min(0).max(1800).optional(),
  tempo: z.string().max(20).optional(),
  scale: z.string().max(300).optional(),
  notes: z.string().max(1000).optional(),
});

export const blockSchema = z.object({
  label: z.string().max(10).optional(),
  title: z.string().trim().min(1).max(120),
  type: z
    .enum(["warmup", "strength", "skill", "conditioning", "accessory", "core", "cooldown"])
    .default("strength"),
  format: z.string().max(120).optional(),
  timeCapMin: z.number().int().min(1).max(240).optional(),
  scoreType: z
    .enum(["none", "time", "rounds_reps", "reps", "load", "distance", "calories"])
    .default("none"),
  notes: z.string().max(2000).optional(),
  items: z.array(itemSchema).min(1).max(30),
});

export const workoutSchema = z.object({
  week: z.number().int().min(1).max(52),
  day: z.number().int().min(1).max(7),
  title: z.string().trim().min(1).max(120),
  notes: z.string().max(2000).optional(),
  estMinutes: z.number().int().min(5).max(300).optional(),
  blocks: z.array(blockSchema).min(1).max(12),
});

export const programImportSchema = z
  .object({
    athleteEmail: z.email(),
    title: z.string().trim().min(1).max(160),
    goal: z.string().max(200).optional(),
    delivery: z.enum(["online", "onground"]).default("online"),
    startDate: z.string().refine(isISODate, "startDate must be YYYY-MM-DD"),
    weeks: z.number().int().min(1).max(52),
    notes: z.string().max(4000).optional(),
    status: z.enum(["draft", "active"]).default("draft"),
    workouts: z.array(workoutSchema).min(1).max(400),
  })
  .superRefine((p, ctx) => {
    const seen = new Set<string>();
    p.workouts.forEach((w, i) => {
      if (w.week > p.weeks) {
        ctx.addIssue({
          code: "custom",
          path: ["workouts", i, "week"],
          message: `week ${w.week} is beyond the program's ${p.weeks} weeks`,
        });
      }
      const k = `${w.week}-${w.day}`;
      if (seen.has(k)) {
        ctx.addIssue({
          code: "custom",
          path: ["workouts", i],
          message: `two workouts on week ${w.week} day ${w.day}`,
        });
      }
      seen.add(k);
    });
  });

export type ProgramImport = z.infer<typeof programImportSchema>;

export const workoutLogSchema = z.object({
  rpe: z.number({ error: "Rate how hard the session was (1–10)." }).int().min(1).max(10),
  durationMin: z.number().int().min(1).max(600).optional(),
  notes: z.string().max(2000).optional(),
  trainedOn: z.string().refine(isISODate).optional(),
  sets: z
    .array(
      z.object({
        itemId: z.uuid(),
        setNumber: z.number().int().min(1).max(50),
        weightKg: z.number().min(0).max(1000).optional(),
        reps: z.number().int().min(0).max(1000).optional(),
      }),
    )
    .max(500)
    .default([]),
  scores: z
    .array(
      z.object({
        blockId: z.uuid(),
        score: z.string().trim().min(1).max(60),
        scaled: z.boolean().default(false),
      }),
    )
    .max(20)
    .default([]),
});

export type WorkoutLogInput = z.infer<typeof workoutLogSchema>;
