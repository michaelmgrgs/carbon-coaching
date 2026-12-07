import { asc } from "drizzle-orm";
import { db, schema } from "@/db";
import { apiUser, ok } from "@/lib/api";

/** The movement library, so Claude reuses exact names (and their demo links). */
export async function GET() {
  const coach = await apiUser("coach");
  if (coach instanceof Response) return coach;
  const list = await db
    .select({ name: schema.movements.name, category: schema.movements.category, videoUrl: schema.movements.videoUrl })
    .from(schema.movements)
    .orderBy(asc(schema.movements.name));
  return ok(list);
}
