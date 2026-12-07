/**
 * Create an API key for a coach and save it as PLATFORM_API_KEY in the env file,
 * so Claude can push plans. The key is never printed.
 *   ENV_FILE=.env.production.local npm run create-api-key -- [--coach email] [--name "Claude"]
 */
import { config } from "dotenv";
const envFile = process.env.ENV_FILE ?? ".env.local";
config({ path: envFile, quiet: true });

import { readFileSync, writeFileSync } from "node:fs";
import { eq } from "drizzle-orm";

async function main() {
  const args = process.argv.slice(2);
  const value = (f: string) => {
    const i = args.indexOf(f);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const { db, schema } = await import("../src/db");
  const { generateApiKey } = await import("../src/lib/auth");

  const coaches = await db.select().from(schema.users).where(eq(schema.users.role, "coach"));
  const wanted = value("--coach")?.toLowerCase();
  const coach = wanted ? coaches.find((c) => c.email === wanted) : coaches.length === 1 ? coaches[0] : undefined;
  if (!coach) throw new Error(coaches.length > 1 ? "Several coaches: pass --coach <email>" : "No coach account found");

  const env = readFileSync(envFile, "utf8");
  if (!/^PLATFORM_API_KEY=/m.test(env)) throw new Error(`${envFile} has no PLATFORM_API_KEY= line`);

  const { key, prefix, hash } = generateApiKey();
  await db.insert(schema.apiKeys).values({ coachId: coach.id, name: value("--name") ?? "Claude", prefix, keyHash: hash });
  writeFileSync(envFile, env.replace(/^PLATFORM_API_KEY=.*$/m, `PLATFORM_API_KEY=${key}`));
  console.log(`✓ Key ${prefix}… created for ${coach.name} and saved to ${envFile}`);
  process.exit(0);
}

main().catch((e) => {
  console.error(`✗ ${e.message}`);
  process.exit(1);
});
