/**
 * Push a program JSON file to the platform (used by Claude's athlete-coach agent).
 *   npm run push-program -- path/to/program.json          → saves as draft (unless "status": "active")
 *   npm run push-program -- path/to/program.json --dry-run → validates only
 * Reads PLATFORM_URL and PLATFORM_API_KEY from the environment or .env.local.
 */
import { config } from "dotenv";
import { readFileSync } from "node:fs";

config({ path: process.env.ENV_FILE ?? ".env.local" });

async function main() {
  const file = process.argv.slice(2).find((a) => !a.startsWith("--"));
  const dryRun = process.argv.includes("--dry-run");
  if (!file) throw new Error("Usage: npm run push-program -- <file.json> [--dry-run]");
  const url = process.env.PLATFORM_URL;
  const key = process.env.PLATFORM_API_KEY;
  if (!url || !key) throw new Error("Set PLATFORM_URL and PLATFORM_API_KEY (in .env.local)");

  const body = readFileSync(file, "utf8");
  JSON.parse(body); // fail early on broken JSON
  const res = await fetch(`${url.replace(/\/$/, "")}/api/v1/coach/programs/import${dryRun ? "?dryRun=1" : ""}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`✗ ${res.status} ${data.error ?? res.statusText}`);
    if (data.details) console.error(JSON.stringify(data.details, null, 2));
    process.exit(1);
  }
  console.log(dryRun ? "✓ Valid (dry run, nothing saved)" : "✓ Program pushed");
  console.log(`  Athlete: ${data.athlete.name} <${data.athlete.email}>`);
  console.log(`  Workouts: ${data.workouts} · new movements: ${data.newMovements}`);
  if (data.movementsMissingVideo?.length) console.log(`  Missing demo links: ${data.movementsMissingVideo.join(", ")}`);
  if (data.reviewUrl) console.log(`  Review: ${data.reviewUrl}`);
}

main().catch((e) => {
  console.error(`✗ ${e.message}`);
  process.exit(1);
});
