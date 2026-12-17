import { Suspense } from "react";
import type { Metadata } from "next";
import { requireAthlete } from "@/lib/auth";
import { todayISO, formatDay } from "@/lib/dates";
import { getVisiblePrograms } from "@/lib/services/programs";
import { getPlannedWorkouts } from "@/lib/services/stats";
import { getCommentCounts } from "@/lib/services/comments";
import { WeekGrid } from "@/components/training";
import { Card, Empty, PageTitle, Pill, Skeleton } from "@/components/ui";

export const metadata: Metadata = { title: "My plan" };

export default function PlanPage() {
  return (
    <Suspense fallback={<Skeleton rows={4} />}>
      <Plan />
    </Suspense>
  );
}

async function Plan() {
  const me = await requireAthlete();
  const today = todayISO();
  const programs = await getVisiblePrograms(me.id);
  if (programs.length === 0) return <Empty>No plan yet — your coach is on it.</Empty>;
  const planned = (await getPlannedWorkouts([me.id], today)).get(me.id) ?? [];
  const comments = await getCommentCounts(planned.map((w) => w.workoutId), "athlete");
  return (
    <div className="space-y-8">
      {programs.map((p) => (
        <section key={p.id} className="space-y-3">
          <PageTitle
            title={p.title}
            subtitle={
              <>
                {p.goal && <>{p.goal} · </>}starts {formatDay(p.startDate)} · {p.weeks} weeks{" "}
                {p.status === "completed" && <Pill>Completed</Pill>}
              </>
            }
          />
          {p.notes && <Card className="whitespace-pre-line text-sm text-muted">{p.notes}</Card>}
          <WeekGrid
            planned={planned.filter((w) => w.programId === p.id)}
            today={today}
            hrefFor={(w) => `/app/workout/${w.workoutId}`}
            comments={comments}
          />
        </section>
      ))}
    </div>
  );
}
