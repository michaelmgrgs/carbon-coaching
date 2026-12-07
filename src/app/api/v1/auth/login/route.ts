import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { signSession, verifyPassword } from "@/lib/auth";
import { fail, ok } from "@/lib/api";

const body = z.object({ email: z.email(), password: z.string().min(1) });

/** Mobile/app login: returns a Bearer token valid for 30 days. */
export async function POST(req: Request) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("Email and password required");
  const user = await db.query.users.findFirst({ where: eq(schema.users.email, parsed.data.email.toLowerCase()) });
  if (!user || !user.active || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
    return fail("Wrong email or password", 401);
  }
  return ok({ token: await signSession(user), user: { id: user.id, name: user.name, email: user.email, role: user.role } });
}
