/**
 * Create a coach account, or change an existing coach's email, name and password.
 * You type the password yourself (hidden); it is never stored in a file.
 *
 *   Live site:  ENV_FILE=.env.production.local npm run set-coach-login
 *   Local:      npm run set-coach-login
 */
import { config } from "dotenv";
config({ path: process.env.ENV_FILE ?? ".env.local" });

import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { eq } from "drizzle-orm";

function ask(question: string, hidden = false): Promise<string> {
  let muted = false;
  const output = new Writable({
    write(chunk, _enc, cb) {
      if (!muted) process.stdout.write(chunk);
      cb();
    },
  });
  const rl = createInterface({ input: process.stdin, output, terminal: true });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write("\n");
      resolve(answer.trim());
    });
    muted = hidden;
  });
}

async function main() {
  const { db, schema } = await import("../src/db");
  const { hashPassword } = await import("../src/lib/auth");
  const target = process.env.DATABASE_URL?.replace(/\/\/[^@]*@/, "//***@") ?? "?";
  console.log(`Database: ${target}\n`);

  const coaches = await db.select().from(schema.users).where(eq(schema.users.role, "coach"));
  if (coaches.length) console.log("Existing coaches:", coaches.map((c) => c.email).join(", "));

  const current = (await ask("Email of the coach to update (leave empty to create a new coach): ")).toLowerCase();
  const email = (await ask("Login email: ")).toLowerCase();
  const name = await ask("Display name: ");
  const password = await ask("New password (min 10 characters, hidden): ", true);
  const again = await ask("Repeat password: ", true);

  if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error("That email doesn't look right.");
  if (password.length < 10) throw new Error("Password must be at least 10 characters.");
  if (password !== again) throw new Error("Passwords don't match.");

  const taken = await db.query.users.findFirst({ where: eq(schema.users.email, email) });
  const passwordHash = await hashPassword(password);

  if (current) {
    const coach = coaches.find((c) => c.email === current);
    if (!coach) throw new Error(`No coach with email ${current}`);
    if (taken && taken.id !== coach.id) throw new Error(`${email} is already used by another account.`);
    await db
      .update(schema.users)
      .set({ email, name: name || coach.name, passwordHash, active: true })
      .where(eq(schema.users.id, coach.id));
    console.log(`✓ Updated coach: ${email}`);
  } else {
    if (taken) throw new Error(`${email} is already used by another account.`);
    await db.insert(schema.users).values({ email, name: name || "Coach", role: "coach", passwordHash });
    console.log(`✓ Created coach: ${email}`);
  }
  process.exit(0);
}

main().catch((e) => {
  console.error(`✗ ${e.message}`);
  process.exit(1);
});
