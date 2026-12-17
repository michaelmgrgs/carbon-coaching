import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAthlete } from "@/lib/auth";
import { formatDay } from "@/lib/dates";
import { formatPrescription } from "@/lib/format";
import { getAthleteWorkout } from "@/lib/services/programs";
import { getWorkoutThreads, markWorkoutThreadsRead } from "@/lib/services/comments";
import { videoUploadsEnabled } from "@/lib/storage";
import { Skeleton } from "@/components/ui";
import { WorkoutLogger, type LoggerBlock } from "./logger";

export default function WorkoutPage({ params }: PageProps<"/app/workout/[id]">) {
  return (
    <Suspense fallback={<Skeleton rows={5} />}>
      <Workout params={params} />
    </Suspense>
  );
}

const LOGGED_TYPES = new Set(["strength", "accessory"]);

async function Workout({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireAthlete();
  const { id } = await params;
  const d = await getAthleteWorkout(me.id, id);
  if (!d) notFound();
  const [threads] = await Promise.all([getWorkoutThreads(d.workout.id, me), markWorkoutThreadsRead(d.workout.id, me)]);

  const blocks: LoggerBlock[] = d.blocks.map((b) => ({
    id: b.id,
    label: b.label,
    title: b.title,
    format: b.format,
    timeCapMin: b.timeCapMin,
    notes: b.notes,
    scoreType: b.scoreType,
    score: d.scores.find((s) => s.blockId === b.id) ?? null,
    thread: threads.get(b.id) ?? [],
    items: b.items.map((it) => {
      const logged = d.sets.filter((s) => s.blockItemId === it.id).sort((a, z) => a.setNumber - z.setNumber);
      const last = d.lastTime.get(it.movementId);
      const tracksSets = !!it.sets && (it.loadType !== "none" || LOGGED_TYPES.has(b.type));
      return {
        id: it.id,
        name: it.movement.name,
        videoUrl: it.movement.videoUrl,
        cues: it.movement.cues,
        prescription: formatPrescription(it),
        scale: it.scale,
        notes: it.notes,
        tracksSets,
        plannedSets: it.sets ?? 0,
        defaultReps: it.reps && /^\d+$/.test(it.reps) ? Number(it.reps) : null,
        logged: logged.map((s) => ({ weightKg: s.weightKg, reps: s.reps })),
        last: last ? { date: formatDay(last.trainedOn), sets: last.sets } : null,
      };
    }),
  }));

  return (
    <div className="space-y-5">
      <div>
        <Link href="/app/plan" className="text-sm text-muted hover:text-ink">← Plan</Link>
        <h1 className="mt-1 text-2xl font-bold">{d.workout.title}</h1>
        <p className="text-sm text-muted">
          Week {d.workout.week} · {formatDay(d.workout.date, { long: true })}
          {d.workout.estMinutes && ` · ~${d.workout.estMinutes} min`}
        </p>
        {d.workout.notes && <p className="mt-2 whitespace-pre-line text-sm text-muted">{d.workout.notes}</p>}
      </div>
      <WorkoutLogger
        workoutId={d.workout.id}
        blocks={blocks}
        videoEnabled={videoUploadsEnabled}
        existing={d.log ? { rpe: d.log.rpe, durationMin: d.log.durationMin, notes: d.log.notes } : null}
      />
    </div>
  );
}
