import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { requireCoach } from "@/lib/auth";
import { getCoachOverview } from "@/lib/services/stats";
import { formatDay, todayISO } from "@/lib/dates";
import { ButtonLink, Card, Empty, FlagPill, PageTitle, Pill, ProgressBar, Skeleton, Stat } from "@/components/ui";

export const metadata: Metadata = { title: "Athletes" };

export default function CoachHome() {
  return (
    <>
      <PageTitle
        title="Athletes"
        subtitle="Who trained, who's on track, and who needs a nudge."
        action={<ButtonLink href="/coach/athletes/new">+ Add athlete</ButtonLink>}
      />
      <Suspense fallback={<Skeleton rows={4} />}>
        <Overview />
      </Suspense>
    </>
  );
}

function lastTrainedLabel(d: string | null, today: string) {
  if (!d) return "Never";
  if (d === today) return "Today";
  return formatDay(d);
}

async function Overview() {
  await requireCoach();
  const today = todayISO();
  const rows = await getCoachOverview(today);
  if (rows.length === 0) {
    return <Empty>No athletes yet. Add your first athlete to start building their plan.</Empty>;
  }
  const flagged = rows.filter((r) => r.stats.flag === "red").length;
  const trainedToday = rows.filter((r) => r.stats.lastTrained === today).length;
  const withPlan = rows.filter((r) => r.program).length;
  const avgCompliance = Math.round(
    rows.filter((r) => r.stats.compliance != null).reduce((s, r) => s + (r.stats.compliance ?? 0), 0) /
      Math.max(1, rows.filter((r) => r.stats.compliance != null).length),
  );

  // Red flags first, then amber, then by name.
  const order = { red: 0, amber: 1, ok: 2 };
  rows.sort((a, b) => order[a.stats.flag] - order[b.stats.flag] || a.athlete.name.localeCompare(b.athlete.name));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Athletes" value={rows.length} sub={`${withPlan} with an active plan`} />
        <Stat label="Trained today" value={trainedToday} />
        <Stat label="Avg compliance" value={`${avgCompliance}%`} />
        <Stat label="Need attention" value={<span className={flagged ? "text-bad" : ""}>{flagged}</span>} sub="3+ missed in a row" />
      </div>

      {/* Phone: cards. Desktop: table. */}
      <div className="space-y-3 md:hidden">
        {rows.map((r) => (
          <Link key={r.athlete.id} href={`/coach/athletes/${r.athlete.id}`} className="block">
            <Card className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="font-semibold">{r.athlete.name}</div>
                <FlagPill flag={r.stats.flag} />
              </div>
              <div className="text-xs text-muted">{r.program?.title ?? "No active plan"}</div>
              {r.progress && (
                <>
                  <ProgressBar value={r.progress.percent} />
                  <div className="flex justify-between text-xs text-muted">
                    <span>This week {r.progress.thisWeekDone}/{r.progress.thisWeekPlanned}</span>
                    <span>🔥 {r.stats.currentStreak}</span>
                    <span>Last: {lastTrainedLabel(r.stats.lastTrained, today)}</span>
                  </div>
                </>
              )}
            </Card>
          </Link>
        ))}
      </div>

      <Card className="hidden overflow-x-auto p-0 md:block">
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase tracking-wide text-muted">
            <tr className="border-b border-line">
              <th className="p-3">Athlete</th>
              <th className="p-3">Plan</th>
              <th className="p-3">Progress</th>
              <th className="p-3">This week</th>
              <th className="p-3">Last trained</th>
              <th className="p-3">Streak</th>
              <th className="p-3">Compliance</th>
              <th className="p-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.athlete.id} className="border-b border-line/60 last:border-0 hover:bg-surface-2/50">
                <td className="p-3">
                  <Link href={`/coach/athletes/${r.athlete.id}`} className="font-medium hover:text-brand">
                    {r.athlete.name}
                  </Link>
                  <div className="text-xs text-muted">
                    {r.profile?.delivery === "onground" ? "On-ground" : "Online"}
                  </div>
                </td>
                <td className="p-3">
                  {r.program ? (
                    <Link href={`/coach/programs/${r.program.id}`} className="hover:text-brand">
                      {r.program.title}
                    </Link>
                  ) : (
                    <Pill>No active plan</Pill>
                  )}
                </td>
                <td className="w-40 p-3">
                  {r.progress ? (
                    <div className="space-y-1">
                      <ProgressBar value={r.progress.percent} />
                      <div className="text-xs text-muted">
                        {r.progress.done}/{r.progress.total} · wk {r.progress.currentWeek}
                      </div>
                    </div>
                  ) : (
                    "–"
                  )}
                </td>
                <td className="p-3 tabular-nums">
                  {r.progress ? `${r.progress.thisWeekDone}/${r.progress.thisWeekPlanned}` : "–"}
                </td>
                <td className="p-3">{lastTrainedLabel(r.stats.lastTrained, today)}</td>
                <td className="p-3 tabular-nums">🔥 {r.stats.currentStreak}</td>
                <td className="p-3 tabular-nums">{r.stats.compliance != null ? `${r.stats.compliance}%` : "–"}</td>
                <td className="p-3">
                  <FlagPill flag={r.stats.flag} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
