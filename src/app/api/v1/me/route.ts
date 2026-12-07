import { getApiUser } from "@/lib/auth";
import { fail, ok } from "@/lib/api";

export async function GET() {
  const user = await getApiUser();
  if (!user) return fail("Not signed in", 401);
  return ok({ id: user.id, name: user.name, email: user.email, role: user.role });
}
