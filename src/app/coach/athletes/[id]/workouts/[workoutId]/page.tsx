import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireCoach } from "@/lib/auth";
import { BlockThread } from "@/components/block-thread";
import { getWorkoutThreads, markWorkoutThreadsRead } from "@/lib/services/comments";
import { videoUploadsEnabled } from "@/lib/storage";
import { formatDay, todayISO } from "@/lib/dates";
import { formatPrescription, kg } from "@/lib/format";
import { getAthleteWorkout } from "@/lib/services/programs";
import { statusFor } from "@/lib/services/stats";
import { ButtonLink, Card, DemoLink, Pill, Skeleton } from "@/components/ui";

/** Coach view of one session in an athlete's plan: what's prescribed, and what she logged. */
export default function CoachWorkoutPage({ params }: PageProps<"/coach/athletes/[id]/workouts/[workoutId]">) {
  return (
    <Suspense fallback={<Skeleton rows={6} />}>
      <CoachWorkout params={params} />
    </Suspense>
  );
}

async function CoachWorkout({ params }: { params: Promise<{ id: string; workoutId: string }> }) {
  const coach = await requireCoach();
  const { id, workoutId } = await params;
  const [athlete, d] = await Promise.all([
    db.query.users.findFirst({ where: eq(schema.users.id, id) }),
    getAthleteWorkout(id, workoutId),
  ]);
  if (!athlete || !d) notFound();
  const [threads] = await Promise.all([getWorkoutThreads(d.workout.id, coach), markWorkoutThreadsRead(d.workout.id, coach)]);

  const today = todayISO();
  const status = statusFor(d.workout.date, d.log?.trainedOn ?? null, today);
  const isToday = d.workout.date === today;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <Link href={`/coach/athletes/${athlete.id}`} className="text-sm text-muted hover:text-ink">
          ← {athlete.name}
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold">{d.workout.title}</h1>
          {status === "done" ? (
            <Pill tone="ok">✓ Done</Pill>
          ) : status === "missed" ? (
            <Pill tone="bad">Missed</Pill>
          ) : isToday ? (
            <Pill tone="brand">Today</Pill>
          ) : (
            <Pill>Upcoming</Pill>
          )}
        </div>
        <p className="text-sm text-muted">
          {d.program.title} · Week {d.workout.week} · {formatDay(d.workout.date, { long: true })}
          {d.workout.estMinutes && ` · ~${d.workout.estMinutes} min`}
        </p>
        {d.workout.notes && <p className="mt-2 whitespace-pre-line text-sm text-muted">{d.workout.notes}</p>}
      </div>

      {d.log && (
        <Card className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
          <span>
            Trained <b>{formatDay(d.log.trainedOn)}</b>
          </span>
          {d.log.rpe != null && (
            <span>
              RPE <b>{d.log.rpe}</b>
            </span>
          )}
          {d.log.durationMin != null && (
            <span>
              <b>{d.log.durationMin}</b> min
            </span>
          )}
          {d.log.notes && <span className="w-full text-muted">“{d.log.notes}”</span>}
        </Card>
      )}

      {d.blocks.map((b) => {
        const score = d.scores.find((s) => s.blockId === b.id);
        return (
          <Card key={b.id} className="space-y-3">
            <div>
              <h2 className="font-semibold">
                {b.label && <span className="mr-1.5 text-brand">{b.label}.</span>}
                {b.title}
              </h2>
              {(b.format || b.timeCapMin) && (
                <p className="text-sm text-muted">
                  {[b.format, b.timeCapMin && `Time cap ${b.timeCapMin} min`].filter(Boolean).join(" · ")}
                </p>
              )}
              {b.notes && <p className="mt-1 whitespace-pre-line text-sm text-muted">{b.notes}</p>}
            </div>
            <div className="space-y-2">
              {b.items.map((it) => {
                const sets = d.sets
                  .filter((s) => s.blockItemId === it.id)
                  .sort((a, z) => a.setNumber - z.setNumber);
                return (
                  <div key={it.id} className="rounded-xl bg-surface-2 px-3 py-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="font-medium">{it.movement.name}</div>
                        <div className="text-sm text-muted">{formatPrescription(it)}</div>
                      </div>
                      <DemoLink url={it.movement.videoUrl} />
                    </div>
                    {(it.scale || it.notes) && (
                      <div className="mt-1 space-y-0.5 text-xs text-muted">
                        {it.notes && <div>{it.notes}</div>}
                        {it.scale && <div>Scale: {it.scale}</div>}
                      </div>
                    )}
                    {sets.length > 0 && (
                      <div className="mt-2 text-sm">
                        <span className="text-muted">Logged: </span>
                        {sets
                          .map((s) => (s.weightKg != null ? `${kg(s.weightKg)}×${s.reps ?? "–"}` : `BW×${s.reps ?? "–"}`))
                          .join(", ")}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {score && (
              <div className="text-sm">
                <span className="text-muted">Score: </span>
                <b>{score.score}</b>
                {score.scaled && <span className="text-muted"> (scaled)</span>}
              </div>
            )}
            <BlockThread blockId={b.id} messages={threads.get(b.id) ?? []} videoEnabled={videoUploadsEnabled} viewer="coach" />
          </Card>
        );
      })}

      <ButtonLink href={`/coach/programs/${d.program.id}`} variant="secondary">
        Edit in program builder
      </ButtonLink>
    </div>
  );
}
