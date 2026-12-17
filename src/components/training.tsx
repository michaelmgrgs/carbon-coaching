import Link from "next/link";
import { IconMessageCircle } from "@tabler/icons-react";
import { formatDay } from "@/lib/dates";
import { kg } from "@/lib/format";
import { MILESTONES } from "@/lib/services/milestones";
import type { PlannedWorkout } from "@/lib/services/stats";
import type { getRecentLogs } from "@/lib/services/athletes";
import type { getBestLifts } from "@/lib/services/logging";
import { Card, Empty, Pill, cx } from "./ui";

const statusStyle = {
  done: "border-ok/40 bg-ok/10 text-ok",
  missed: "border-bad/40 bg-bad/10 text-bad",
  pending: "border-line bg-surface-2 text-muted",
};

/** Green = easy, amber = hard, red = very hard. */
function rpeStyle(rpe: number) {
  return rpe >= 9 ? "bg-bad/20 text-bad" : rpe >= 7 ? "bg-warn/20 text-warn" : "bg-ok/20 text-ok";
}

/** Planned workouts grouped by week, coloured by done / missed / upcoming. */
export function WeekGrid({
  planned,
  today,
  hrefFor,
  comments,
}: {
  planned: PlannedWorkout[];
  today: string;
  hrefFor?: (p: PlannedWorkout) => string;
  /** Per workout id: message count and how many are unread by the viewer. */
  comments?: Map<string, { total: number; unread: number }>;
}) {
  if (planned.length === 0) return <Empty>No workouts in this plan yet.</Empty>;
  const weeks = new Map<number, PlannedWorkout[]>();
  for (const p of planned) weeks.set(p.week, [...(weeks.get(p.week) ?? []), p]);
  return (
    <div className="space-y-3">
      {[...weeks.entries()].map(([week, list]) => (
        <div key={week}>
          <div className="mb-1.5 flex items-center justify-between text-xs uppercase tracking-wide text-muted">
            <span>Week {week}</span>
            <span>
              {list.filter((p) => p.status === "done").length}/{list.length}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {list.map((p) => {
              const isToday = p.date === today;
              const c = comments?.get(p.workoutId);
              const inner = (
                <div
                  className={cx(
                    "h-full rounded-xl border px-3 py-2 text-xs",
                    statusStyle[p.status],
                    isToday && "ring-2 ring-brand",
                    hrefFor &&
                      "transition duration-200 ease-out group-hover:-translate-y-1 group-hover:scale-[1.02] group-hover:border-brand group-hover:shadow-lg group-hover:shadow-brand/20 group-focus-visible:-translate-y-1 group-focus-visible:border-brand group-focus-visible:shadow-lg group-focus-visible:shadow-brand/20",
                  )}
                >
                  <div className="flex items-start justify-between gap-1">
                    <div className="font-medium text-ink">{p.title}</div>
                    {c && c.total > 0 && (
                      <span
                        className={cx(
                          "flex shrink-0 items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-semibold",
                          c.unread > 0 ? "bg-brand text-white" : "bg-surface-2 text-muted",
                        )}
                        title={c.unread > 0 ? `${c.unread} new comment${c.unread > 1 ? "s" : ""}` : `${c.total} comments`}
                      >
                        <IconMessageCircle size={12} />
                        {c.unread > 0 ? `${c.unread} new` : c.total}
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex items-center justify-between gap-1">
                    <span>{isToday ? "Today" : formatDay(p.date)}</span>
                    <span>{p.status === "done" ? "✓ Done" : p.status === "missed" ? "Missed" : ""}</span>
                  </div>
                  {p.status === "done" && (
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <span className="text-muted">Rating</span>
                      {p.rpe != null ? (
                        <span className={cx("rounded-md px-1.5 py-0.5 font-semibold", rpeStyle(p.rpe))}>
                          RPE {p.rpe}/10
                        </span>
                      ) : (
                        <span className="text-muted">not rated</span>
                      )}
                    </div>
                  )}
                </div>
              );
              return hrefFor ? (
                <Link key={p.workoutId} href={hrefFor(p)} className="group block rounded-xl outline-none">
                  {inner}
                </Link>
              ) : (
                <div key={p.workoutId}>{inner}</div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

export function RecentLogs({ logs }: { logs: Awaited<ReturnType<typeof getRecentLogs>> }) {
  if (logs.length === 0) return <Empty>Nothing logged yet.</Empty>;
  return (
    <div className="space-y-3">
      {logs.map(({ log, workout, lifts, scores }) => (
        <Card key={log.id} className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-medium">{workout.title}</div>
              <div className="text-xs text-muted">
                {formatDay(log.trainedOn, { long: true })} · Week {workout.week} day {workout.day}
              </div>
            </div>
            <div className="flex gap-1.5">
              {log.rpe && <Pill tone="brand">RPE {log.rpe}</Pill>}
              {log.durationMin && <Pill>{log.durationMin} min</Pill>}
            </div>
          </div>
          {lifts.length > 0 && (
            <ul className="space-y-1 text-sm">
              {lifts.map((l, i) => (
                <li key={i} className="flex flex-wrap gap-x-2">
                  <span className="text-muted">{l.name}:</span>
                  <span className="tabular-nums">
                    {l.sets
                      .map((s) => `${s.weightKg != null ? s.weightKg : "BW"}×${s.reps ?? "?"}`)
                      .join(", ")}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {scores.length > 0 && (
            <ul className="space-y-1 text-sm">
              {scores.map((s, i) => (
                <li key={i}>
                  <span className="text-muted">
                    {s.label ? `${s.label}. ` : ""}
                    {s.block}:
                  </span>{" "}
                  <span className="font-medium">{s.score}</span> {s.scaled && <Pill>Scaled</Pill>}
                </li>
              ))}
            </ul>
          )}
          {log.notes && <p className="rounded-lg bg-bg p-2 text-sm text-muted">“{log.notes}”</p>}
        </Card>
      ))}
    </div>
  );
}

export function BadgeGrid({
  earned,
  showLocked = true,
}: {
  earned: { code: string; scope: string; unlockedAt: Date }[];
  showLocked?: boolean;
}) {
  const counts = new Map<string, number>();
  for (const e of earned) counts.set(e.code, (counts.get(e.code) ?? 0) + 1);
  const list = showLocked ? MILESTONES : MILESTONES.filter((m) => counts.has(m.code));
  if (list.length === 0) return <Empty>No badges yet.</Empty>;
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5">
      {list.map((m) => {
        const n = counts.get(m.code) ?? 0;
        return (
          <div
            key={m.code}
            title={m.description}
            className={cx(
              "flex flex-col items-center rounded-xl border p-3 text-center",
              n ? "border-brand/40 bg-brand/10" : "border-line bg-surface opacity-40 grayscale",
            )}
          >
            <div className="text-2xl">{m.icon}</div>
            <div className="mt-1 text-xs font-semibold leading-tight">{m.title}</div>
            <div className="mt-0.5 text-[10px] leading-tight text-muted">{m.description}</div>
            {n > 1 && <div className="mt-1 text-[10px] text-brand">×{n}</div>}
          </div>
        );
      })}
    </div>
  );
}

export function BestLifts({ lifts }: { lifts: Awaited<ReturnType<typeof getBestLifts>> }) {
  if (lifts.best.length === 0) return <Empty>Log some weights to see best lifts here.</Empty>;
  const byMovement = new Map<string, typeof lifts.best>();
  for (const b of lifts.best) byMovement.set(b.movement.name, [...(byMovement.get(b.movement.name) ?? []), b]);
  return (
    <div className="space-y-2">
      {[...byMovement.entries()].map(([name, rows]) => (
        <div key={name} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-2 px-3 py-2 text-sm">
          <span className="font-medium">{name}</span>
          <span className="flex flex-wrap gap-1.5">
            {rows.map((r) => (
              <Pill key={r.pr.id} tone={r.pr.isBaseline ? "neutral" : "brand"}>
                {r.pr.reps}RM {kg(r.pr.weightKg)}
              </Pill>
            ))}
          </span>
        </div>
      ))}
    </div>
  );
}
