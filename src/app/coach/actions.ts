"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, asc, eq, max } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { db, schema } from "@/db";
import { generateApiKey, hashPassword, requireCoach } from "@/lib/auth";
import { isISODate } from "@/lib/dates";
import { archiveOtherActive, ensureMovements, slugify } from "@/lib/services/programs";

export type ActionState = { error?: string; ok?: string; secret?: string } | undefined;

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const optStr = (f: FormData, k: string) => str(f, k) || null;
const optNum = (f: FormData, k: string) => {
  const v = str(f, k);
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const optInt = (f: FormData, k: string) => {
  const n = optNum(f, k);
  return n == null ? null : Math.round(n);
};

function refreshAll() {
  revalidatePath("/", "layout");
}

function tempPassword() {
  return randomBytes(6).toString("base64url");
}

// ---------- Athletes ----------

export async function createAthleteAction(_: ActionState, f: FormData): Promise<ActionState> {
  const coach = await requireCoach();
  const name = str(f, "name");
  const email = str(f, "email").toLowerCase();
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) return { error: "Name and a valid email are required." };
  const exists = await db.query.users.findFirst({ where: eq(schema.users.email, email) });
  if (exists) return { error: "An account with that email already exists." };
  const password = tempPassword();
  const [user] = await db
    .insert(schema.users)
    .values({ name, email, role: "athlete", coachId: coach.id, passwordHash: await hashPassword(password) })
    .returning();
  await db.insert(schema.athleteProfiles).values({
    userId: user.id,
    goal: optStr(f, "goal"),
    delivery: str(f, "delivery") === "onground" ? "onground" : "online",
    bodyweightKg: optNum(f, "bodyweightKg"),
    injuries: optStr(f, "injuries"),
    notes: optStr(f, "notes"),
  });
  refreshAll();
  return {
    ok: `${name} can now sign in with ${email}. Share this temporary password with them (shown only once):`,
    secret: password,
  };
}

export async function updateAthleteAction(_: ActionState, f: FormData): Promise<ActionState> {
  await requireCoach();
  const id = str(f, "id");
  const name = str(f, "name");
  const email = str(f, "email").toLowerCase();
  if (!name) return { error: "Name is required." };
  if (!/^\S+@\S+\.\S+$/.test(email)) return { error: "Enter a valid email." };
  const taken = await db.query.users.findFirst({ where: eq(schema.users.email, email) });
  if (taken && taken.id !== id) return { error: "Another account already uses that email." };
  await db
    .update(schema.users)
    .set({ name, email })
    .where(and(eq(schema.users.id, id), eq(schema.users.role, "athlete")));
  const profile = {
    goal: optStr(f, "goal"),
    delivery: (str(f, "delivery") === "onground" ? "onground" : "online") as "online" | "onground",
    bodyweightKg: optNum(f, "bodyweightKg"),
    injuries: optStr(f, "injuries"),
    notes: optStr(f, "notes"),
  };
  await db
    .insert(schema.athleteProfiles)
    .values({ userId: id, ...profile })
    .onConflictDoUpdate({ target: schema.athleteProfiles.userId, set: profile });
  refreshAll();
  return { ok: "Saved." };
}

export async function resetAthletePasswordAction(_: ActionState, f: FormData): Promise<ActionState> {
  await requireCoach();
  const id = str(f, "id");
  const password = tempPassword();
  await db
    .update(schema.users)
    .set({ passwordHash: await hashPassword(password) })
    .where(and(eq(schema.users.id, id), eq(schema.users.role, "athlete")));
  return { ok: "New temporary password (shown only once):", secret: password };
}

export async function setAthleteActiveAction(f: FormData) {
  await requireCoach();
  await db
    .update(schema.users)
    .set({ active: str(f, "active") === "true" })
    .where(and(eq(schema.users.id, str(f, "id")), eq(schema.users.role, "athlete")));
  refreshAll();
}

// ---------- Programs ----------

export async function createProgramAction(_: ActionState, f: FormData): Promise<ActionState> {
  const coach = await requireCoach();
  const athleteId = str(f, "athleteId");
  const title = str(f, "title");
  const startDate = str(f, "startDate");
  const weeks = optInt(f, "weeks") ?? 4;
  if (!athleteId || !title || !isISODate(startDate)) return { error: "Athlete, title and start date are required." };
  if (weeks < 1 || weeks > 52) return { error: "Weeks must be between 1 and 52." };
  const [program] = await db
    .insert(schema.programs)
    .values({
      athleteId,
      coachId: coach.id,
      title,
      startDate,
      weeks,
      goal: optStr(f, "goal"),
      delivery: str(f, "delivery") === "onground" ? "onground" : "online",
      notes: optStr(f, "notes"),
      source: "manual",
    })
    .returning();
  refreshAll();
  redirect(`/coach/programs/${program.id}`);
}

export async function updateProgramAction(_: ActionState, f: FormData): Promise<ActionState> {
  await requireCoach();
  const id = str(f, "id");
  const startDate = str(f, "startDate");
  const weeks = optInt(f, "weeks");
  if (!str(f, "title") || !isISODate(startDate) || !weeks) return { error: "Title, start date and weeks are required." };
  await db
    .update(schema.programs)
    .set({ title: str(f, "title"), goal: optStr(f, "goal"), notes: optStr(f, "notes"), startDate, weeks })
    .where(eq(schema.programs.id, id));
  refreshAll();
  return { ok: "Saved." };
}

export async function setProgramStatusAction(f: FormData) {
  await requireCoach();
  const id = str(f, "id");
  const status = str(f, "status") as "draft" | "active" | "completed" | "archived";
  if (!["draft", "active", "completed", "archived"].includes(status)) return;
  const program = await db.query.programs.findFirst({ where: eq(schema.programs.id, id) });
  if (!program) return;
  await db.transaction(async (tx) => {
    await tx.update(schema.programs).set({ status }).where(eq(schema.programs.id, id));
    if (status === "active") await archiveOtherActive(tx, program.athleteId, id);
  });
  refreshAll();
}

export async function deleteProgramAction(f: FormData) {
  await requireCoach();
  await db.delete(schema.programs).where(eq(schema.programs.id, str(f, "id")));
  refreshAll();
  redirect("/coach/programs");
}

// ---------- Program builder ----------

export async function addWorkoutAction(_: ActionState, f: FormData): Promise<ActionState> {
  await requireCoach();
  const programId = str(f, "programId");
  const week = optInt(f, "week");
  const day = optInt(f, "day");
  const title = str(f, "title");
  if (!week || !day || day < 1 || day > 7 || !title) return { error: "Week, day (1–7) and title are required." };
  const taken = await db.query.workouts.findFirst({
    where: and(eq(schema.workouts.programId, programId), eq(schema.workouts.week, week), eq(schema.workouts.day, day)),
  });
  if (taken) return { error: `Week ${week} day ${day} already has a workout.` };
  await db.insert(schema.workouts).values({
    programId,
    week,
    day,
    title,
    notes: optStr(f, "notes"),
    estMinutes: optInt(f, "estMinutes"),
  });
  refreshAll();
  return { ok: "Workout added." };
}

export async function deleteWorkoutAction(f: FormData) {
  await requireCoach();
  await db.delete(schema.workouts).where(eq(schema.workouts.id, str(f, "id")));
  refreshAll();
}

export async function addBlockAction(_: ActionState, f: FormData): Promise<ActionState> {
  await requireCoach();
  const workoutId = str(f, "workoutId");
  const values = readBlockForm(f);
  if (!values) return { error: "Block title is required." };
  const [{ pos }] = await db
    .select({ pos: max(schema.workoutBlocks.position) })
    .from(schema.workoutBlocks)
    .where(eq(schema.workoutBlocks.workoutId, workoutId));
  const position = (pos ?? -1) + 1;
  await db
    .insert(schema.workoutBlocks)
    .values({ workoutId, position, ...values, label: values.label ?? String.fromCharCode(65 + position) });
  refreshAll();
  return { ok: "Block added." };
}

export async function deleteBlockAction(f: FormData) {
  await requireCoach();
  const [deleted] = await db
    .delete(schema.workoutBlocks)
    .where(eq(schema.workoutBlocks.id, str(f, "id")))
    .returning({ workoutId: schema.workoutBlocks.workoutId });
  if (deleted) await relabelBlocks(deleted.workoutId);
  refreshAll();
}

/** Read the exercise fields shared by "add" and "edit"; resolves (or creates) the movement. */
async function readItemForm(f: FormData) {
  const movementName = str(f, "movement");
  if (!movementName) return { error: "Pick or type a movement." } as const;
  const videoUrl = optStr(f, "videoUrl");
  if (videoUrl && !/^https?:\/\//.test(videoUrl)) return { error: "Demo link must start with http:// or https://" } as const;
  const movements = await ensureMovements(db, [{ name: movementName, videoUrl: videoUrl ?? undefined }]);
  const movement = movements.get(slugify(movementName))!;
  // A link typed here replaces the library's link for this movement.
  if (videoUrl && movement.videoUrl !== videoUrl) {
    await db.update(schema.movements).set({ videoUrl }).where(eq(schema.movements.id, movement.id));
  }
  return {
    values: {
      movementId: movement.id,
      sets: optInt(f, "sets"),
      reps: optStr(f, "reps"),
      loadType: (str(f, "loadType") || "none") as schema.BlockItem["loadType"],
      loadValue: optNum(f, "loadValue"),
      restSec: optInt(f, "restSec"),
      tempo: optStr(f, "tempo"),
      scale: optStr(f, "scale"),
      notes: optStr(f, "notes"),
    },
  } as const;
}

export async function addItemAction(_: ActionState, f: FormData): Promise<ActionState> {
  await requireCoach();
  const blockId = str(f, "blockId");
  const parsed = await readItemForm(f);
  if ("error" in parsed) return { error: parsed.error };
  const [{ pos }] = await db
    .select({ pos: max(schema.blockItems.position) })
    .from(schema.blockItems)
    .where(eq(schema.blockItems.blockId, blockId));
  await db.insert(schema.blockItems).values({ blockId, position: (pos ?? -1) + 1, ...parsed.values });
  refreshAll();
  return { ok: "Added." };
}

/** Edit an exercise. Logged sets stay attached to it. */
export async function updateItemAction(_: ActionState, f: FormData): Promise<ActionState> {
  await requireCoach();
  const parsed = await readItemForm(f);
  if ("error" in parsed) return { error: parsed.error };
  await db.update(schema.blockItems).set(parsed.values).where(eq(schema.blockItems.id, str(f, "id")));
  refreshAll();
  return { ok: "Saved." };
}

function readBlockForm(f: FormData) {
  const title = str(f, "title");
  if (!title) return null;
  return {
    title,
    label: optStr(f, "label"),
    type: (str(f, "type") || "strength") as schema.WorkoutBlock["type"],
    format: optStr(f, "format"),
    timeCapMin: optInt(f, "timeCapMin"),
    scoreType: (str(f, "scoreType") || "none") as schema.WorkoutBlock["scoreType"],
    notes: optStr(f, "notes"),
  };
}

export async function updateBlockAction(_: ActionState, f: FormData): Promise<ActionState> {
  await requireCoach();
  const values = readBlockForm(f);
  if (!values) return { error: "Block title is required." };
  await db.update(schema.workoutBlocks).set(values).where(eq(schema.workoutBlocks.id, str(f, "id")));
  refreshAll();
  return { ok: "Saved." };
}

export async function updateWorkoutAction(_: ActionState, f: FormData): Promise<ActionState> {
  await requireCoach();
  const id = str(f, "id");
  const day = optInt(f, "day");
  const title = str(f, "title");
  if (!day || day < 1 || day > 7 || !title) return { error: "Day (1–7) and title are required." };
  const workout = await db.query.workouts.findFirst({ where: eq(schema.workouts.id, id) });
  if (!workout) return { error: "Workout not found." };
  if (day !== workout.day) {
    const taken = await db.query.workouts.findFirst({
      where: and(
        eq(schema.workouts.programId, workout.programId),
        eq(schema.workouts.week, workout.week),
        eq(schema.workouts.day, day),
      ),
    });
    if (taken) return { error: `Day ${day} of week ${workout.week} already has a workout.` };
  }
  await db
    .update(schema.workouts)
    .set({ day, title, estMinutes: optInt(f, "estMinutes"), notes: optStr(f, "notes") })
    .where(eq(schema.workouts.id, id));
  refreshAll();
  return { ok: "Saved." };
}

/** Keep A, B, C… labels in order after blocks move or are deleted (custom labels are left alone). */
async function relabelBlocks(workoutId: string) {
  const blocks = await db
    .select()
    .from(schema.workoutBlocks)
    .where(eq(schema.workoutBlocks.workoutId, workoutId))
    .orderBy(asc(schema.workoutBlocks.position));
  if (!blocks.every((b) => !b.label || /^[A-Z]$/.test(b.label))) return;
  for (const [i, b] of blocks.entries()) {
    const label = String.fromCharCode(65 + i);
    if (b.label !== label || b.position !== i) {
      await db.update(schema.workoutBlocks).set({ label, position: i }).where(eq(schema.workoutBlocks.id, b.id));
    }
  }
}

/** Put a workout's blocks in the given order (drag and drop), then re-letter them A, B, C… */
export async function reorderBlocksAction(workoutId: string, orderedIds: string[]) {
  await requireCoach();
  const blocks = await db
    .select({ id: schema.workoutBlocks.id })
    .from(schema.workoutBlocks)
    .where(eq(schema.workoutBlocks.workoutId, workoutId));
  const ids = new Set(blocks.map((b) => b.id));
  if (orderedIds.length !== ids.size || !orderedIds.every((id) => ids.has(id))) return { error: "Blocks changed. Reload and try again." };
  await db.transaction(async (tx) => {
    for (const [pos, id] of orderedIds.entries()) {
      await tx.update(schema.workoutBlocks).set({ position: pos }).where(eq(schema.workoutBlocks.id, id));
    }
  });
  await relabelBlocks(workoutId);
  refreshAll();
  return { ok: true };
}

/** Move a block or exercise one place up or down (swaps with its neighbour). */
export async function moveAction(f: FormData) {
  await requireCoach();
  const kind = str(f, "kind");
  const id = str(f, "id");
  const dir = str(f, "dir") === "up" ? -1 : 1;
  if (kind === "block") {
    const block = await db.query.workoutBlocks.findFirst({ where: eq(schema.workoutBlocks.id, id) });
    if (!block) return;
    const siblings = await db
      .select()
      .from(schema.workoutBlocks)
      .where(eq(schema.workoutBlocks.workoutId, block.workoutId))
      .orderBy(asc(schema.workoutBlocks.position));
    const i = siblings.findIndex((b) => b.id === id);
    const j = i + dir;
    if (j < 0 || j >= siblings.length) return;
    [siblings[i], siblings[j]] = [siblings[j], siblings[i]];
    await db.transaction(async (tx) => {
      for (const [pos, b] of siblings.entries()) {
        await tx.update(schema.workoutBlocks).set({ position: pos }).where(eq(schema.workoutBlocks.id, b.id));
      }
    });
    await relabelBlocks(block.workoutId);
  } else if (kind === "item") {
    const item = await db.query.blockItems.findFirst({ where: eq(schema.blockItems.id, id) });
    if (!item) return;
    const siblings = await db
      .select()
      .from(schema.blockItems)
      .where(eq(schema.blockItems.blockId, item.blockId))
      .orderBy(asc(schema.blockItems.position));
    const i = siblings.findIndex((b) => b.id === id);
    const j = i + dir;
    if (j < 0 || j >= siblings.length) return;
    [siblings[i], siblings[j]] = [siblings[j], siblings[i]];
    await db.transaction(async (tx) => {
      for (const [pos, it] of siblings.entries()) {
        await tx.update(schema.blockItems).set({ position: pos }).where(eq(schema.blockItems.id, it.id));
      }
    });
  }
  refreshAll();
}

export async function deleteItemAction(f: FormData) {
  await requireCoach();
  await db.delete(schema.blockItems).where(eq(schema.blockItems.id, str(f, "id")));
  refreshAll();
}

/** Copy every workout of one week into another (empty) week. */
export async function duplicateWeekAction(_: ActionState, f: FormData): Promise<ActionState> {
  await requireCoach();
  const programId = str(f, "programId");
  const from = optInt(f, "from");
  const to = optInt(f, "to");
  if (!from || !to || from === to) return { error: "Choose two different weeks." };
  const program = await db.query.programs.findFirst({ where: eq(schema.programs.id, programId) });
  if (!program) return { error: "Program not found." };
  if (to > program.weeks) return { error: `This program has ${program.weeks} weeks.` };
  const target = await db.query.workouts.findFirst({
    where: and(eq(schema.workouts.programId, programId), eq(schema.workouts.week, to)),
  });
  if (target) return { error: `Week ${to} already has workouts. Delete them first.` };
  const source = await db
    .select()
    .from(schema.workouts)
    .where(and(eq(schema.workouts.programId, programId), eq(schema.workouts.week, from)));
  if (source.length === 0) return { error: `Week ${from} is empty.` };
  await db.transaction(async (tx) => {
    for (const w of source) {
      const [nw] = await tx
        .insert(schema.workouts)
        .values({ programId, week: to, day: w.day, title: w.title, notes: w.notes, estMinutes: w.estMinutes })
        .returning();
      const blocks = await tx
        .select()
        .from(schema.workoutBlocks)
        .where(eq(schema.workoutBlocks.workoutId, w.id))
        .orderBy(asc(schema.workoutBlocks.position));
      for (const b of blocks) {
        const { id: _bid, workoutId: _w, ...bRest } = b;
        const [nb] = await tx.insert(schema.workoutBlocks).values({ ...bRest, workoutId: nw.id }).returning();
        const items = await tx.select().from(schema.blockItems).where(eq(schema.blockItems.blockId, b.id));
        if (items.length) {
          await tx.insert(schema.blockItems).values(items.map(({ id: _iid, blockId: _b, ...i }) => ({ ...i, blockId: nb.id })));
        }
      }
    }
  });
  refreshAll();
  return { ok: `Week ${from} copied to week ${to}. Adjust the loads for progression.` };
}

// ---------- Movement library ----------

export async function saveMovementAction(_: ActionState, f: FormData): Promise<ActionState> {
  await requireCoach();
  const id = str(f, "id");
  const name = str(f, "name");
  const videoUrl = optStr(f, "videoUrl");
  if (!name) return { error: "Name is required." };
  if (videoUrl && !/^https?:\/\//.test(videoUrl)) return { error: "Demo link must start with http:// or https://" };
  const values = { name, slug: slugify(name), videoUrl, category: optStr(f, "category"), cues: optStr(f, "cues") };
  try {
    if (id) await db.update(schema.movements).set(values).where(eq(schema.movements.id, id));
    else await db.insert(schema.movements).values(values);
  } catch {
    return { error: "A movement with that name already exists." };
  }
  refreshAll();
  return { ok: "Saved." };
}

// ---------- API keys (for Claude) ----------

export async function createApiKeyAction(_: ActionState, f: FormData): Promise<ActionState> {
  const coach = await requireCoach();
  const name = str(f, "name") || "Claude";
  const { key, prefix, hash } = generateApiKey();
  await db.insert(schema.apiKeys).values({ coachId: coach.id, name, prefix, keyHash: hash });
  refreshAll();
  return { ok: "Copy this key now — it won't be shown again:", secret: key };
}

export async function revokeApiKeyAction(f: FormData) {
  const coach = await requireCoach();
  await db
    .delete(schema.apiKeys)
    .where(and(eq(schema.apiKeys.id, str(f, "id")), eq(schema.apiKeys.coachId, coach.id)));
  refreshAll();
}
