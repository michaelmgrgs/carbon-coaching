import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import { addDays } from "@/lib/dates";
import type { ProgramImport } from "@/lib/validation/program-import";

export function slugify(name: string) {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

/** Calendar date of a workout: start date + (week-1)*7 + (day-1). */
export function workoutDate(startDate: string, week: number, day: number) {
  return addDays(startDate, (week - 1) * 7 + (day - 1));
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Find movements by name (case-insensitive), creating missing ones. */
export async function ensureMovements(
  tx: Tx | typeof db,
  wanted: { name: string; videoUrl?: string; category?: string }[],
) {
  const bySlug = new Map<string, { name: string; videoUrl?: string; category?: string }>();
  for (const w of wanted) {
    const s = slugify(w.name);
    const prev = bySlug.get(s);
    bySlug.set(s, { ...prev, ...w, videoUrl: w.videoUrl ?? prev?.videoUrl });
  }
  const slugs = [...bySlug.keys()];
  if (slugs.length === 0) return new Map<string, schema.Movement>();

  const existing = await tx.select().from(schema.movements).where(inArray(schema.movements.slug, slugs));
  const map = new Map(existing.map((m) => [m.slug, m]));
  const created: string[] = [];

  for (const [slug, w] of bySlug) {
    const found = map.get(slug);
    if (!found) {
      const [m] = await tx
        .insert(schema.movements)
        .values({ name: w.name.trim(), slug, videoUrl: w.videoUrl ?? null, category: w.category ?? null })
        .returning();
      map.set(slug, m);
      created.push(m.name);
    } else if (!found.videoUrl && w.videoUrl) {
      // Fill in a missing demo link, never overwrite one the coach set.
      const [m] = await tx
        .update(schema.movements)
        .set({ videoUrl: w.videoUrl })
        .where(eq(schema.movements.id, found.id))
        .returning();
      map.set(slug, m);
    }
  }
  return map;
}

export class ImportError extends Error {}

/** Create a whole program (workouts → blocks → items) in one transaction. */
export async function importProgram(
  coachId: string,
  input: ProgramImport,
  opts: { dryRun?: boolean; source?: string } = {},
) {
  const athlete = await db.query.users.findFirst({
    where: and(eq(schema.users.email, input.athleteEmail.toLowerCase()), eq(schema.users.role, "athlete")),
  });
  if (!athlete) throw new ImportError(`No athlete account with email ${input.athleteEmail}`);

  const movementNames = input.workouts.flatMap((w) =>
    w.blocks.flatMap((b) =>
      b.items.map((i) => ({ name: i.movement, videoUrl: i.videoUrl, category: i.category })),
    ),
  );

  const existing = await db
    .select({ slug: schema.movements.slug, videoUrl: schema.movements.videoUrl, name: schema.movements.name })
    .from(schema.movements)
    .where(inArray(schema.movements.slug, [...new Set(movementNames.map((m) => slugify(m.name)))]));
  const existingMap = new Map(existing.map((m) => [m.slug, m]));
  const newMovements = [...new Set(movementNames.map((m) => slugify(m.name)))].filter((s) => !existingMap.has(s));
  const withVideo = new Set(
    movementNames.filter((m) => m.videoUrl).map((m) => slugify(m.name)),
  );
  const missingVideos = [...new Set(movementNames.map((m) => slugify(m.name)))]
    .filter((s) => !existingMap.get(s)?.videoUrl && !withVideo.has(s))
    .map((s) => existingMap.get(s)?.name ?? movementNames.find((m) => slugify(m.name) === s)!.name);

  const summary = {
    athlete: { id: athlete.id, name: athlete.name, email: athlete.email },
    workouts: input.workouts.length,
    newMovements: newMovements.length,
    movementsMissingVideo: missingVideos,
  };
  if (opts.dryRun) return { ...summary, programId: null as string | null, dryRun: true };

  const programId = await db.transaction(async (tx) => {
    const movementMap = await ensureMovements(tx, movementNames);
    const [program] = await tx
      .insert(schema.programs)
      .values({
        athleteId: athlete.id,
        coachId,
        title: input.title,
        goal: input.goal ?? null,
        delivery: input.delivery,
        startDate: input.startDate,
        weeks: input.weeks,
        notes: input.notes ?? null,
        status: input.status,
        source: opts.source ?? "import",
      })
      .returning();

    for (const w of input.workouts) {
      const [workout] = await tx
        .insert(schema.workouts)
        .values({
          programId: program.id,
          week: w.week,
          day: w.day,
          title: w.title,
          notes: w.notes ?? null,
          estMinutes: w.estMinutes ?? null,
        })
        .returning();
      for (const [bi, b] of w.blocks.entries()) {
        const [block] = await tx
          .insert(schema.workoutBlocks)
          .values({
            workoutId: workout.id,
            position: bi,
            label: b.label ?? String.fromCharCode(65 + bi),
            title: b.title,
            type: b.type,
            format: b.format ?? null,
            timeCapMin: b.timeCapMin ?? null,
            scoreType: b.scoreType,
            notes: b.notes ?? null,
          })
          .returning();
        await tx.insert(schema.blockItems).values(
          b.items.map((it, ii) => ({
            blockId: block.id,
            position: ii,
            movementId: movementMap.get(slugify(it.movement))!.id,
            sets: it.sets ?? null,
            reps: it.reps ?? null,
            loadType: it.loadType,
            loadValue: it.loadValue ?? null,
            restSec: it.restSec ?? null,
            tempo: it.tempo ?? null,
            scale: it.scale ?? null,
            notes: it.notes ?? null,
          })),
        );
      }
    }
    if (input.status === "active") await archiveOtherActive(tx, athlete.id, program.id);
    return program.id;
  });

  return { ...summary, programId, dryRun: false };
}

/** An athlete has one active program at a time; activating one completes the others. */
export async function archiveOtherActive(tx: Tx | typeof db, athleteId: string, keepId: string) {
  await tx
    .update(schema.programs)
    .set({ status: "completed" })
    .where(
      and(
        eq(schema.programs.athleteId, athleteId),
        eq(schema.programs.status, "active"),
        ne(schema.programs.id, keepId),
      ),
    );
}

/** Full program tree, workouts ordered by week/day, with dates. */
export async function getProgramTree(programId: string) {
  const program = await db.query.programs.findFirst({
    where: eq(schema.programs.id, programId),
  });
  if (!program) return null;
  const workouts = await db
    .select()
    .from(schema.workouts)
    .where(eq(schema.workouts.programId, programId))
    .orderBy(asc(schema.workouts.week), asc(schema.workouts.day));
  const tree = await loadWorkoutTrees(workouts.map((w) => w.id));
  return {
    program,
    workouts: workouts.map((w) => ({
      ...w,
      date: workoutDate(program.startDate, w.week, w.day),
      blocks: tree.get(w.id) ?? [],
    })),
  };
}

export type BlockWithItems = schema.WorkoutBlock & {
  items: (schema.BlockItem & { movement: schema.Movement })[];
};

/** Blocks and items (with movement) for a set of workouts. */
export async function loadWorkoutTrees(workoutIds: string[]) {
  const result = new Map<string, BlockWithItems[]>();
  if (workoutIds.length === 0) return result;
  const blocks = await db
    .select()
    .from(schema.workoutBlocks)
    .where(inArray(schema.workoutBlocks.workoutId, workoutIds))
    .orderBy(asc(schema.workoutBlocks.position));
  const items = blocks.length
    ? await db
        .select({ item: schema.blockItems, movement: schema.movements })
        .from(schema.blockItems)
        .innerJoin(schema.movements, eq(schema.blockItems.movementId, schema.movements.id))
        .where(inArray(schema.blockItems.blockId, blocks.map((b) => b.id)))
        .orderBy(asc(schema.blockItems.position))
    : [];
  const byBlock = new Map<string, BlockWithItems["items"]>();
  for (const r of items) {
    const list = byBlock.get(r.item.blockId) ?? [];
    list.push({ ...r.item, movement: r.movement });
    byBlock.set(r.item.blockId, list);
  }
  for (const b of blocks) {
    const list = result.get(b.workoutId) ?? [];
    list.push({ ...b, items: byBlock.get(b.id) ?? [] });
    result.set(b.workoutId, list);
  }
  return result;
}

/** The athlete's current program: the active one, else the newest completed. */
export async function getCurrentProgram(athleteId: string) {
  const [active] = await db
    .select()
    .from(schema.programs)
    .where(and(eq(schema.programs.athleteId, athleteId), eq(schema.programs.status, "active")))
    .orderBy(desc(schema.programs.startDate))
    .limit(1);
  return active ?? null;
}

/** Programs an athlete is allowed to see (never drafts). */
export async function getVisiblePrograms(athleteId: string) {
  return db
    .select()
    .from(schema.programs)
    .where(
      and(
        eq(schema.programs.athleteId, athleteId),
        inArray(schema.programs.status, ["active", "completed"]),
      ),
    )
    .orderBy(desc(schema.programs.startDate));
}

/** One workout for an athlete, checked for ownership, plus their existing log. */
export async function getAthleteWorkout(athleteId: string, workoutId: string) {
  const [row] = await db
    .select({ workout: schema.workouts, program: schema.programs })
    .from(schema.workouts)
    .innerJoin(schema.programs, eq(schema.workouts.programId, schema.programs.id))
    .where(
      and(
        eq(schema.workouts.id, workoutId),
        eq(schema.programs.athleteId, athleteId),
        inArray(schema.programs.status, ["active", "completed"]),
      ),
    );
  if (!row) return null;
  const tree = await loadWorkoutTrees([workoutId]);
  const blocks = tree.get(workoutId) ?? [];
  const log = await db.query.workoutLogs.findFirst({
    where: and(eq(schema.workoutLogs.athleteId, athleteId), eq(schema.workoutLogs.workoutId, workoutId)),
  });
  const sets = log
    ? await db.select().from(schema.setLogs).where(eq(schema.setLogs.workoutLogId, log.id))
    : [];
  const scores = log
    ? await db.select().from(schema.blockScores).where(eq(schema.blockScores.workoutLogId, log.id))
    : [];
  const movementIds = [...new Set(blocks.flatMap((b) => b.items.map((i) => i.movementId)))];
  const lastTime = await getLastTimeByMovement(athleteId, movementIds, log?.id);
  return {
    program: row.program,
    workout: { ...row.workout, date: workoutDate(row.program.startDate, row.workout.week, row.workout.day) },
    blocks,
    log: log ?? null,
    sets,
    scores,
    lastTime,
  };
}

/** For each movement: the sets from the most recent other session where it was logged. */
export async function getLastTimeByMovement(athleteId: string, movementIds: string[], excludeLogId?: string) {
  const out = new Map<string, { trainedOn: string; sets: { weightKg: number | null; reps: number | null }[] }>();
  if (movementIds.length === 0) return out;
  const rows = await db
    .select({
      movementId: schema.blockItems.movementId,
      logId: schema.workoutLogs.id,
      trainedOn: schema.workoutLogs.trainedOn,
      completedAt: schema.workoutLogs.completedAt,
      setNumber: schema.setLogs.setNumber,
      weightKg: schema.setLogs.weightKg,
      reps: schema.setLogs.reps,
    })
    .from(schema.setLogs)
    .innerJoin(schema.workoutLogs, eq(schema.setLogs.workoutLogId, schema.workoutLogs.id))
    .innerJoin(schema.blockItems, eq(schema.setLogs.blockItemId, schema.blockItems.id))
    .where(and(eq(schema.workoutLogs.athleteId, athleteId), inArray(schema.blockItems.movementId, movementIds)))
    .orderBy(desc(schema.workoutLogs.trainedOn), desc(schema.workoutLogs.completedAt), asc(schema.setLogs.setNumber));
  const chosenLog = new Map<string, string>();
  for (const r of rows) {
    if (r.logId === excludeLogId) continue;
    if (!chosenLog.has(r.movementId)) chosenLog.set(r.movementId, r.logId);
    if (chosenLog.get(r.movementId) !== r.logId) continue;
    const entry = out.get(r.movementId) ?? { trainedOn: r.trainedOn, sets: [] };
    entry.sets.push({ weightKg: r.weightKg, reps: r.reps });
    out.set(r.movementId, entry);
  }
  return out;
}
