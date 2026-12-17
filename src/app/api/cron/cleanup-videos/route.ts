import { inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { fail, ok } from "@/lib/api";
import { VIDEO_RETENTION_DAYS, deleteVideosOlderThan, videoUploadsEnabled } from "@/lib/storage";

/**
 * Daily (Vercel Cron, see vercel.json): delete form videos older than 30 days,
 * including uploads that were never posted. The comment stays; its video is replaced by a note.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return fail("Unauthorized", 401);
  if (!videoUploadsEnabled) return ok({ deleted: 0, note: "storage not configured" });

  const cutoff = new Date(Date.now() - VIDEO_RETENTION_DAYS * 86_400_000);
  const keys = await deleteVideosOlderThan(cutoff);
  for (let i = 0; i < keys.length; i += 500) {
    await db
      .update(schema.blockComments)
      .set({ videoKey: null, videoExpired: true })
      .where(inArray(schema.blockComments.videoKey, keys.slice(i, i + 500)));
  }
  return ok({ deleted: keys.length });
}
