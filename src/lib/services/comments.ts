import { and, asc, count, eq, inArray, isNull, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import type { User } from "@/db/schema";
import { APP_TIMEZONE } from "@/lib/dates";
import { presignVideoView, videoUploadsEnabled } from "@/lib/storage";

export type ThreadMessage = {
  id: string;
  authorName: string;
  fromCoach: boolean;
  mine: boolean;
  body: string | null;
  videoUrl: string | null;
  videoExpired: boolean;
  at: string;
};

export class CommentError extends Error {}

/** The block, its workout and the athlete whose plan it belongs to. */
export async function blockContext(blockId: string) {
  const [row] = await db
    .select({
      blockId: schema.workoutBlocks.id,
      workoutId: schema.workouts.id,
      athleteId: schema.programs.athleteId,
      programStatus: schema.programs.status,
    })
    .from(schema.workoutBlocks)
    .innerJoin(schema.workouts, eq(schema.workoutBlocks.workoutId, schema.workouts.id))
    .innerJoin(schema.programs, eq(schema.workouts.programId, schema.programs.id))
    .where(eq(schema.workoutBlocks.id, blockId));
  return row ?? null;
}

/** Throws unless this user may read and write the block's thread. */
export async function assertThreadAccess(user: User, blockId: string) {
  const ctx = await blockContext(blockId);
  if (!ctx) throw new CommentError("That block no longer exists.");
  if (user.role === "athlete") {
    if (ctx.athleteId !== user.id || ctx.programStatus === "draft" || ctx.programStatus === "archived")
      throw new CommentError("You can't comment on this block.");
  }
  return ctx;
}

const fmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: APP_TIMEZONE,
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

/** All threads of one workout, grouped by block id, oldest message first. */
export async function getWorkoutThreads(workoutId: string, viewer: User) {
  const rows = await db
    .select({ c: schema.blockComments, name: schema.users.name, role: schema.users.role })
    .from(schema.blockComments)
    .innerJoin(schema.users, eq(schema.blockComments.authorId, schema.users.id))
    .where(eq(schema.blockComments.workoutId, workoutId))
    .orderBy(asc(schema.blockComments.createdAt));
  const threads = new Map<string, ThreadMessage[]>();
  for (const { c, name, role } of rows) {
    const videoUrl = c.videoKey && videoUploadsEnabled ? await presignVideoView(c.videoKey) : null;
    const list = threads.get(c.blockId) ?? [];
    list.push({
      id: c.id,
      authorName: role === "coach" ? "Coach" : name.split(" ")[0],
      fromCoach: role === "coach",
      mine: c.authorId === viewer.id,
      body: c.body,
      videoUrl,
      videoExpired: c.videoExpired,
      at: fmt.format(c.createdAt),
    });
    threads.set(c.blockId, list);
  }
  return threads;
}

/** Mark the other side's messages in this workout as read by the viewer. */
export async function markWorkoutThreadsRead(workoutId: string, viewer: User) {
  const others = db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(ne(schema.users.role, viewer.role));
  await db
    .update(schema.blockComments)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(schema.blockComments.workoutId, workoutId),
        isNull(schema.blockComments.readAt),
        inArray(schema.blockComments.authorId, others),
      ),
    );
}

/** Per workout: total messages and how many from the other side are unread by this viewer. */
export async function getCommentCounts(workoutIds: string[], viewerRole: User["role"]) {
  const out = new Map<string, { total: number; unread: number }>();
  if (workoutIds.length === 0) return out;
  const rows = await db
    .select({
      workoutId: schema.blockComments.workoutId,
      role: schema.users.role,
      unread: isNull(schema.blockComments.readAt),
      n: count(),
    })
    .from(schema.blockComments)
    .innerJoin(schema.users, eq(schema.blockComments.authorId, schema.users.id))
    .where(inArray(schema.blockComments.workoutId, workoutIds))
    .groupBy(schema.blockComments.workoutId, schema.users.role, isNull(schema.blockComments.readAt));
  for (const r of rows) {
    const cur = out.get(r.workoutId) ?? { total: 0, unread: 0 };
    cur.total += r.n;
    if (r.role !== viewerRole && r.unread) cur.unread += r.n;
    out.set(r.workoutId, cur);
  }
  return out;
}

export async function addBlockComment(user: User, blockId: string, body: string | null, videoKey: string | null) {
  const ctx = await assertThreadAccess(user, blockId);
  if (!body && !videoKey) throw new CommentError("Write a comment or add a video.");
  if (videoKey && !videoKey.startsWith(`form-videos/${ctx.athleteId}/${blockId}/`))
    throw new CommentError("That video upload doesn't belong to this block.");
  await db.insert(schema.blockComments).values({
    blockId,
    workoutId: ctx.workoutId,
    authorId: user.id,
    body,
    videoKey,
  });
  return ctx;
}

export async function deleteBlockComment(user: User, commentId: string) {
  const [c] = await db
    .delete(schema.blockComments)
    .where(and(eq(schema.blockComments.id, commentId), eq(schema.blockComments.authorId, user.id)))
    .returning();
  if (!c) throw new CommentError("You can only delete your own comments.");
  return c;
}
