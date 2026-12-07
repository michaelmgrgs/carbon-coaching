import { apiUser, ok } from "@/lib/api";
import { getCoachOverview } from "@/lib/services/stats";

/** All athletes with plan progress and compliance (for Claude and dashboards). */
export async function GET() {
  const coach = await apiUser("coach");
  if (coach instanceof Response) return coach;
  const rows = await getCoachOverview();
  return ok(
    rows.map((r) => ({
      id: r.athlete.id,
      name: r.athlete.name,
      email: r.athlete.email,
      profile: r.profile,
      program: r.program && { id: r.program.id, title: r.program.title, startDate: r.program.startDate, weeks: r.program.weeks },
      progress: r.progress,
      stats: r.stats,
    })),
  );
}
