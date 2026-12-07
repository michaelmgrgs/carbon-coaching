import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireCoach } from "@/lib/auth";
import { addDays, formatDay, todayISO } from "@/lib/dates";
import { ActionForm } from "@/components/action-form";
import { Card, Empty, Field, Input, PageTitle, Pill, Select, Skeleton, Textarea } from "@/components/ui";
import { createProgramAction } from "../actions";

export const metadata: Metadata = { title: "Programs" };

const tone = { active: "ok", draft: "warn", completed: "neutral", archived: "neutral" } as const;

export default function ProgramsPage({ searchParams }: PageProps<"/coach/programs">) {
  return (
    <>
      <PageTitle title="Programs" subtitle="Build plans by hand here, or let Claude push them as drafts for you to review." />
      <Suspense fallback={<Skeleton rows={4} />}>
        <Programs searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Programs({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireCoach();
  const sp = await searchParams;
  const preselect = typeof sp.athlete === "string" ? sp.athlete : "";
  const athletes = await db
    .select({ id: schema.users.id, name: schema.users.name })
    .from(schema.users)
    .where(eq(schema.users.role, "athlete"))
    .orderBy(schema.users.name);
  const programs = await db
    .select({ program: schema.programs, athlete: schema.users })
    .from(schema.programs)
    .innerJoin(schema.users, eq(schema.programs.athleteId, schema.users.id))
    .orderBy(desc(schema.programs.createdAt));
  // Next Sunday by default (the gym's week starts on Sunday).
  const today = todayISO();
  const dow = new Date(`${today}T00:00:00Z`).getUTCDay();
  const nextSunday = addDays(today, (7 - dow) % 7);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <div className="space-y-3">
        {programs.length === 0 && <Empty>No programs yet.</Empty>}
        {programs.map(({ program: p, athlete }) => (
          <Link key={p.id} href={`/coach/programs/${p.id}`} className="block">
            <Card className="flex flex-wrap items-center justify-between gap-2 hover:border-brand/50">
              <div>
                <div className="font-semibold">{p.title}</div>
                <div className="text-xs text-muted">
                  {athlete.name} · starts {formatDay(p.startDate)} · {p.weeks} weeks
                  {p.source !== "manual" && " · from Claude"}
                </div>
              </div>
              <Pill tone={tone[p.status]}>{p.status}</Pill>
            </Card>
          </Link>
        ))}
      </div>
      <Card className="h-fit">
        <h2 className="mb-3 font-semibold">New program</h2>
        {athletes.length === 0 ? (
          <p className="text-sm text-muted">
            <Link href="/coach/athletes/new" className="text-brand">Add an athlete</Link> first.
          </p>
        ) : (
          <ActionForm action={createProgramAction} submitLabel="Create & open builder">
            <Field label="Athlete">
              <Select name="athleteId" defaultValue={preselect} required>
                <option value="" disabled>Choose…</option>
                {athletes.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Title">
              <Input name="title" placeholder="HYROX Block 1 — Base" required />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Start date">
                <Input name="startDate" type="date" defaultValue={nextSunday} required />
              </Field>
              <Field label="Weeks">
                <Input name="weeks" type="number" min={1} max={52} defaultValue={4} required />
              </Field>
            </div>
            <Field label="Goal">
              <Input name="goal" placeholder="Sub-75 HYROX Open" />
            </Field>
            <Field label="Coaching type">
              <Select name="delivery" defaultValue="online">
                <option value="online">Online</option>
                <option value="onground">On-ground</option>
              </Select>
            </Field>
            <Field label="Notes for the athlete">
              <Textarea name="notes" />
            </Field>
          </ActionForm>
        )}
      </Card>
    </div>
  );
}
