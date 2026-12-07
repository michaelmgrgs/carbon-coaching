import { Suspense } from "react";
import type { Metadata } from "next";
import { requireAthlete } from "@/lib/auth";
import { formatDay, todayISO } from "@/lib/dates";
import { kg } from "@/lib/format";
import { getPlannedWorkouts, summarize } from "@/lib/services/stats";
import { getBestLifts } from "@/lib/services/logging";
import { getAthleteMilestones } from "@/lib/services/milestones";
import { getRecentLogs } from "@/lib/services/athletes";
import { BadgeGrid, BestLifts, RecentLogs } from "@/components/training";
import { Card, PageTitle, Skeleton, Stat } from "@/components/ui";

export const metadata: Metadata = { title: "Progress" };

export default function ProgressPage() {
  return (
    <Suspense fallback={<Skeleton rows={5} />}>
      <Progress />
    </Suspense>
  );
}

async function Progress() {
  const me = await requireAthlete();
  const planned = (await getPlannedWorkouts([me.id], todayISO())).get(me.id) ?? [];
  const stats = summarize(planned);
  const [lifts, milestones, recent] = await Promise.all([
    getBestLifts(me.id),
    getAthleteMilestones(me.id),
    getRecentLogs(me.id, 10),
  ]);
  return (
    <div className="space-y-6">
      <PageTitle title="Your progress" subtitle="Every rep counts. Keep showing up." />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Current streak" value={`🔥 ${stats.currentStreak}`} />
        <Stat label="Best streak" value={stats.bestStreak} />
        <Stat label="Workouts" value={stats.done} />
        <Stat label="Consistency" value={stats.compliance != null ? `${stats.compliance}%` : "–"} />
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">
          Badges <span className="text-sm font-normal text-muted">{new Set(milestones.map((m) => m.code)).size} unlocked</span>
        </h2>
        <BadgeGrid earned={milestones} />
      </section>

      {lifts.prHistory.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Recent PRs</h2>
          <Card className="space-y-1.5">
            {lifts.prHistory.slice(0, 8).map((r) => (
              <div key={r.pr.id} className="flex justify-between text-sm">
                <span>📈 {r.movement.name} · {r.pr.reps} rep{r.pr.reps > 1 ? "s" : ""}</span>
                <span className="tabular-nums text-muted">
                  {kg(r.pr.weightKg)} · {formatDay(r.pr.achievedOn)}
                </span>
              </div>
            ))}
          </Card>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Best lifts</h2>
        <BestLifts lifts={lifts} />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Recent sessions</h2>
        <RecentLogs logs={recent} />
      </section>
    </div>
  );
}
