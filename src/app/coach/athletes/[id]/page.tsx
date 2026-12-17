import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireCoach } from "@/lib/auth";
import { getAthleteDetail } from "@/lib/services/athletes";
import { getCommentCounts } from "@/lib/services/comments";
import { formatDay } from "@/lib/dates";
import { ActionForm, ConfirmButton } from "@/components/action-form";
import { BadgeGrid, BestLifts, RecentLogs, WeekGrid } from "@/components/training";
import { ButtonLink, Card, Field, FlagPill, Input, PageTitle, Pill, ProgressBar, Skeleton, Stat } from "@/components/ui";
import { resetAthletePasswordAction, setAthleteActiveAction, updateAthleteAction } from "../../actions";
import { AthleteProfileFields } from "../athlete-fields";

export default function AthletePage({ params }: PageProps<"/coach/athletes/[id]">) {
  return (
    <Suspense fallback={<Skeleton rows={5} />}>
      <AthleteDetail params={params} />
    </Suspense>
  );
}

async function AthleteDetail({ params }: { params: Promise<{ id: string }> }) {
  await requireCoach();
  const { id } = await params;
  const d = await getAthleteDetail(id);
  if (!d) notFound();
  const { user, profile, stats, progress, active } = d;
  const comments = await getCommentCounts(d.activePlanned.map((w) => w.workoutId), "coach");

  return (
    <div className="space-y-6">
      <PageTitle
        title={user.name}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            {user.email} · {profile?.delivery === "onground" ? "On-ground" : "Online"}
            {profile?.goal && <> · {profile.goal}</>}
            {!user.active && <Pill tone="bad">Deactivated</Pill>}
          </span>
        }
        action={<ButtonLink href={`/coach/programs?athlete=${user.id}`}>+ New plan</ButtonLink>}
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Status" value={<FlagPill flag={stats.flag} />} />
        <Stat label="Streak" value={`🔥 ${stats.currentStreak}`} sub={`Best ${stats.bestStreak}`} />
        <Stat label="Compliance" value={stats.compliance != null ? `${stats.compliance}%` : "–"} sub={`${stats.missed} missed`} />
        <Stat label="Workouts done" value={stats.done} />
        <Stat label="Last trained" value={<span className="text-lg">{stats.lastTrained ? formatDay(stats.lastTrained) : "Never"}</span>} />
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Current plan</h2>
        {active && progress ? (
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Link href={`/coach/programs/${active.id}`} className="font-semibold hover:text-brand">
                {active.title}
              </Link>
              <span className="text-sm text-muted">
                Week {progress.currentWeek} of {active.weeks} · {progress.done}/{progress.total} done
              </span>
            </div>
            <ProgressBar value={progress.percent} />
            <WeekGrid
              planned={d.activePlanned}
              today={d.today}
              hrefFor={(p) => `/coach/athletes/${user.id}/workouts/${p.workoutId}`}
              comments={comments}
            />
          </Card>
        ) : (
          <Card className="text-sm text-muted">
            No active plan.{" "}
            {d.programs.some((p) => p.status === "draft") && "There's a draft waiting to be activated below."}
          </Card>
        )}
        {d.programs.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {d.programs.map((p) => (
              <Link key={p.id} href={`/coach/programs/${p.id}`}>
                <Pill tone={p.status === "active" ? "ok" : p.status === "draft" ? "warn" : "neutral"}>
                  {p.title} · {p.status}
                </Pill>
              </Link>
            ))}
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Recent sessions</h2>
          <RecentLogs logs={d.recent} />
        </section>
        <div className="space-y-6">
          <section className="space-y-3">
            <h2 className="text-lg font-semibold">Best lifts</h2>
            <BestLifts lifts={d.lifts} />
          </section>
          <section className="space-y-3">
            <h2 className="text-lg font-semibold">Badges ({d.milestones.length})</h2>
            <BadgeGrid earned={d.milestones} showLocked={false} />
          </section>
        </div>
      </div>

      <section className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="mb-3 font-semibold">Profile</h2>
          <ActionForm action={updateAthleteAction}>
            <input type="hidden" name="id" value={user.id} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Full name">
                <Input name="name" defaultValue={user.name} required />
              </Field>
              <Field label="Email (used to sign in)">
                <Input name="email" type="email" defaultValue={user.email} required />
              </Field>
            </div>
            <AthleteProfileFields d={profile ?? {}} />
          </ActionForm>
        </Card>
        <Card className="space-y-4">
          <h2 className="font-semibold">Account</h2>
          <ActionForm action={resetAthletePasswordAction} submitLabel="Reset password" submitClassName="w-full sm:w-auto">
            <input type="hidden" name="id" value={user.id} />
            <p className="text-sm text-muted">Creates a new temporary password for {user.name.split(" ")[0]}.</p>
          </ActionForm>
          <ConfirmButton
            action={setAthleteActiveAction}
            fields={{ id: user.id, active: String(!user.active) }}
            label={user.active ? "Deactivate athlete" : "Reactivate athlete"}
            confirm={user.active ? `Deactivate ${user.name}? They won't be able to sign in.` : undefined}
            variant={user.active ? "danger" : "secondary"}
          />
        </Card>
      </section>
    </div>
  );
}
