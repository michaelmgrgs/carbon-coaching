/**
 * Add the starter movement library (no accounts, no demo data). Safe to re-run.
 *   Live:  ENV_FILE=.env.production.local npm run load-movements
 */
import { config } from "dotenv";
config({ path: process.env.ENV_FILE ?? ".env.local" });

async function main() {
  const { db } = await import("../src/db");
  const { ensureMovements } = await import("../src/lib/services/programs");
  const { STARTER_MOVEMENTS } = await import("../src/db/starter-movements");
  await ensureMovements(db, STARTER_MOVEMENTS.map(([name, category]) => ({ name, category })));
  console.log(`✓ ${STARTER_MOVEMENTS.length} starter movements in the library`);
  process.exit(0);
}

main().catch((e) => {
  console.error(`✗ ${e.message}`);
  process.exit(1);
});
