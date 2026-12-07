import { apiUser, ok } from "@/lib/api";
import { getAthleteHome } from "@/lib/services/athlete-home";

export async function GET() {
  const user = await apiUser("athlete");
  if (user instanceof Response) return user;
  return ok(await getAthleteHome(user.id));
}
