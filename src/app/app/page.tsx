import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { requireAthlete } from "@/lib/auth";
import { formatDay } from "@/lib/dates";
import { getAthleteHome } from "@/lib/services/athlete-home";
import type { PlannedWorkout } from "@/lib/services/stats";
import { Button, ButtonLink, Card, Empty, ProgressBar, Skeleton, Stat, cx } from "@/components/ui";
import { dismissBadgesAction } from "./actions";

export const metadata: Metadata = { title: "Today" };

export default function TodayPage() {
  return (
    <Suspense fallback={<Skeleton rows={4} />}>
      <Today />
    </Suspense>
  );
}

function WorkoutCard({ p, label, highlight }: { p: PlannedWorkout; label: string; highlight?: boolean }) {
  return (
    <Link href={`/app/workout/${p.workoutId}`} className="block">
      <Card className={cx("space-y-3", highlight && "border-brand/60 bg-gradient-to-br from-brand/15 to-surface")}>
        <div className="text-xs font-medium uppercase tracking-wide text-brand">{label}</div>
        <div className="text-xl font-bold">{p.title}</div>
        <div className="text-sm text-muted">
          Week {p.week} · {formatDay(p.date, { long: true })}
        </div>
        {p.status === "done" ? (
          <div className="text-sm font-medium text-ok">✓ Done — tap to review or edit</div>
        ) : (
          <span className="inline-flex h-11 items-center rounded-xl bg-brand px-5 text-sm font-semibold text-white">Start workout →</span>
        )}
      </Card>
    </Link>
  );
}

async function Today() {
  const me = await requireAthlete();
  const h = await getAthleteHome(me.id);
  const first = me.name.split(" ")[0];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Hey {first} 👋</h1>
        <p className="text-sm text-muted">{formatDay(h.today, { long: true })}</p>
      </div>

      {h.unseen.length > 0 && (
        <Card className="border-brand/50 bg-brand/10">
          <div className="text-sm font-semibold">New badge{h.unseen.length > 1 ? "s" : ""} unlocked!</div>
          <div className="mt-2 flex flex-wrap gap-3">
            {h.unseen.map((b) => (
              <div key={b.id} className="flex items-center gap-2">
                <span className="text-2xl">{b.icon}</span>
                <span className="text-sm">
                  <b>{b.title}</b>
                  <span className="block text-xs text-muted">{b.description}</span>
                </span>
              </div>
            ))}
          </div>
          <form action={dismissBadgesAction} className="mt-3">
            <input type="hidden" name="ids" value={h.unseen.map((b) => b.id).join(",")} />
            <Button size="sm" variant="secondary">Nice!</Button>
          </form>
        </Card>
      )}

      {!h.program ? (
        <Empty>Your coach is preparing your plan. You&apos;ll see your workouts here as soon as it&apos;s published.</Empty>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            <Stat label="Streak" value={`🔥${h.stats.currentStreak}`} />
            <Stat label="Plan" value={`${h.progress?.percent ?? 0}%`} />
            <Stat label="Badges" value={h.badgeCount} />
          </div>

          {h.yesterday && <WorkoutCard p={h.yesterday} label="Catch up — still counts today" />}
          {h.todays ? (
            <WorkoutCard p={h.todays} label="Today's workout" highlight />
          ) : (
            <Card className="text-sm text-muted">
              Rest day — recover well.
              {h.next && <> Next up: <b className="text-ink">{h.next.title}</b> on {formatDay(h.next.date)}.</>}
            </Card>
          )}
          {!h.todays && h.next && <WorkoutCard p={h.next} label="Coming up" />}

          {h.progress && (
            <Card className="space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold">{h.program.title}</span>
                <span className="text-muted">Week {h.progress.currentWeek}/{h.program.weeks}</span>
              </div>
              <ProgressBar value={h.progress.percent} />
              <div className="text-xs text-muted">
                {h.progress.done} of {h.progress.total} workouts done · this week {h.progress.thisWeekDone}/{h.progress.thisWeekPlanned}
              </div>
              <div className="flex gap-1.5">
                {h.thisWeek.map((p) => (
                  <Link
                    key={p.workoutId}
                    href={`/app/workout/${p.workoutId}`}
                    title={p.title}
                    className={cx(
                      "flex h-9 flex-1 items-center justify-center rounded-lg text-xs font-medium",
                      p.status === "done" ? "bg-ok/20 text-ok" : p.status === "missed" ? "bg-bad/15 text-bad" : "bg-surface-2 text-muted",
                      p.date === h.today && "ring-2 ring-brand",
                    )}
                  >
                    {formatDay(p.date).slice(0, 3)}
                  </Link>
                ))}
              </div>
            </Card>
          )}
          <ButtonLink href="/app/plan" variant="secondary" className="w-full">See full plan</ButtonLink>
        </>
      )}
    </div>
  );
}
