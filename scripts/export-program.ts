/**
 * Export a program (with every edit made in the dashboard) to the import JSON format,
 * e.g. to copy it to the live site or reuse it as a template.
 *   npm run export-program -- <programId> [out.json] [--email new@athlete.com]
 */
import { config } from "dotenv";
config({ path: process.env.ENV_FILE ?? ".env.local" });

import { writeFileSync } from "node:fs";
import { eq } from "drizzle-orm";

async function main() {
  const args = process.argv.slice(2);
  const emailIdx = args.indexOf("--email");
  const email = emailIdx >= 0 ? args.splice(emailIdx, 2)[1] : undefined;
  const [programId, out] = args;
  if (!programId) throw new Error("Usage: npm run export-program -- <programId> [out.json] [--email x]");

  const { db, schema } = await import("../src/db");
  const { getProgramTree } = await import("../src/lib/services/programs");
  const tree = await getProgramTree(programId);
  if (!tree) throw new Error("Program not found");
  const athlete = await db.query.users.findFirst({ where: eq(schema.users.id, tree.program.athleteId) });
  const opt = <T,>(v: T | null) => (v == null ? undefined : v);

  const json = {
    athleteEmail: email ?? athlete!.email,
    title: tree.program.title,
    goal: opt(tree.program.goal),
    delivery: tree.program.delivery,
    startDate: tree.program.startDate,
    weeks: tree.program.weeks,
    notes: opt(tree.program.notes),
    status: tree.program.status === "active" ? "active" : "draft",
    workouts: tree.workouts.map((w) => ({
      week: w.week,
      day: w.day,
      title: w.title,
      notes: opt(w.notes),
      estMinutes: opt(w.estMinutes),
      blocks: w.blocks.map((b) => ({
        label: opt(b.label),
        title: b.title,
        type: b.type,
        format: opt(b.format),
        timeCapMin: opt(b.timeCapMin),
        scoreType: b.scoreType,
        notes: opt(b.notes),
        items: b.items.map((i) => ({
          movement: i.movement.name,
          videoUrl: opt(i.movement.videoUrl),
          category: opt(i.movement.category),
          sets: opt(i.sets),
          reps: opt(i.reps),
          loadType: i.loadType,
          loadValue: opt(i.loadValue),
          restSec: opt(i.restSec),
          tempo: opt(i.tempo),
          scale: opt(i.scale),
          notes: opt(i.notes),
        })),
      })),
    })),
  };
  const text = JSON.stringify(json, null, 2) + "\n";
  if (out) {
    writeFileSync(out, text);
    console.log(`✓ Exported "${json.title}" (${json.workouts.length} workouts) → ${out}`);
  } else process.stdout.write(text);
  process.exit(0);
}

main().catch((e) => {
  console.error(`✗ ${e.message}`);
  process.exit(1);
});
