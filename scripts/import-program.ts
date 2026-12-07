/**
 * Import a program JSON straight into a database (no API key needed), with the
 * same validation as the API. Use it to copy plans to the live site:
 *   ENV_FILE=.env.production.local npm run import-program -- <file.json> [--email athlete@x.com] [--active] [--dry-run]
 */
import { config } from "dotenv";
config({ path: process.env.ENV_FILE ?? ".env.local" });

import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";

async function main() {
  const args = process.argv.slice(2);
  const flag = (f: string) => {
    const i = args.indexOf(f);
    return i >= 0 ? args.splice(i, 1).length > 0 : false;
  };
  const value = (f: string) => {
    const i = args.indexOf(f);
    return i >= 0 ? args.splice(i, 2)[1] : undefined;
  };
  const email = value("--email");
  const coachEmail = value("--coach");
  const active = flag("--active");
  const dryRun = flag("--dry-run");
  const file = args[0];
  if (!file) throw new Error("Usage: npm run import-program -- <file.json> [--email x] [--coach x] [--active] [--dry-run]");

  const { db, schema } = await import("../src/db");
  const { importProgram } = await import("../src/lib/services/programs");
  const { programImportSchema } = await import("../src/lib/validation/program-import");

  const raw = JSON.parse(readFileSync(file, "utf8"));
  if (email) raw.athleteEmail = email;
  if (active) raw.status = "active";
  const parsed = programImportSchema.safeParse(raw);
  if (!parsed.success) {
    for (const i of parsed.error.issues) console.error(`  ${i.path.join(".")}: ${i.message}`);
    throw new Error("Program JSON is invalid");
  }

  const coaches = await db.select().from(schema.users).where(eq(schema.users.role, "coach"));
  const coach = coachEmail ? coaches.find((c) => c.email === coachEmail.toLowerCase()) : coaches.length === 1 ? coaches[0] : undefined;
  if (!coach) throw new Error(coaches.length > 1 ? "Several coaches: pass --coach <email>" : "No coach account found");

  const r = await importProgram(coach.id, parsed.data, { dryRun, source: "claude" });
  console.log(dryRun ? "✓ Valid (dry run, nothing saved)" : `✓ Imported as ${parsed.data.status}`);
  console.log(`  Athlete: ${r.athlete.name} <${r.athlete.email}> · coach: ${coach.name}`);
  console.log(`  Workouts: ${r.workouts} · new movements: ${r.newMovements}`);
  if (r.movementsMissingVideo.length) console.log(`  Missing demo links: ${r.movementsMissingVideo.join(", ")}`);
  if (r.programId) console.log(`  Program id: ${r.programId}`);
  process.exit(0);
}

main().catch((e) => {
  console.error(`✗ ${e.message}`);
  process.exit(1);
});
