"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import {
  CommentError,
  addBlockComment,
  assertThreadAccess,
  deleteBlockComment,
} from "@/lib/services/comments";
import { MAX_VIDEO_BYTES, deleteVideo, presignVideoUpload, videoUploadsEnabled } from "@/lib/storage";

type Fail = { ok: false; error: string };

async function run<T>(fn: () => Promise<T>): Promise<T | Fail> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof CommentError) return { ok: false, error: e.message };
    throw e;
  }
}

async function me() {
  const user = await getCurrentUser();
  if (!user) throw new CommentError("Please sign in again.");
  return user;
}

const EXT: Record<string, string> = { "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm", "video/3gpp": "3gp" };

/** Step 1 of a video comment: a short-lived URL the browser uploads the file to. */
export async function requestVideoUploadAction(blockId: string, contentType: string, size: number) {
  return run(async () => {
    if (!videoUploadsEnabled) throw new CommentError("Video uploads aren't switched on yet.");
    const user = await me();
    const ctx = await assertThreadAccess(user, blockId);
    if (!contentType.startsWith("video/")) throw new CommentError("Choose a video file.");
    if (size > MAX_VIDEO_BYTES) throw new CommentError("That video is too big (max 200 MB). Trim it to the key set.");
    const key = `form-videos/${ctx.athleteId}/${blockId}/${randomUUID()}.${EXT[contentType] ?? "mp4"}`;
    return { ok: true as const, key, url: await presignVideoUpload(key, contentType) };
  });
}

/** Step 2 (or the only step for text): save the message. */
export async function postBlockCommentAction(blockId: string, body: string, videoKey: string | null) {
  return run(async () => {
    const user = await me();
    const text = body.trim().slice(0, 2000) || null;
    await addBlockComment(user, blockId, text, videoKey);
    revalidatePath("/", "layout");
    return { ok: true as const };
  });
}

export async function deleteBlockCommentAction(commentId: string) {
  return run(async () => {
    const user = await me();
    const c = await deleteBlockComment(user, commentId);
    if (c.videoKey) await deleteVideo(c.videoKey).catch(() => {});
    revalidatePath("/", "layout");
    return { ok: true as const };
  });
}
