import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { asc, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireCoach } from "@/lib/auth";
import { ActionForm } from "@/components/action-form";
import { Card, DemoLink, Field, Input, PageTitle, Pill, Skeleton } from "@/components/ui";
import { saveMovementAction } from "../actions";

export const metadata: Metadata = { title: "Movements" };

export default function MovementsPage({ searchParams }: PageProps<"/coach/movements">) {
  return (
    <>
      <PageTitle title="Movement library" subtitle="Every exercise athletes see links to its demo video here." />
      <Suspense fallback={<Skeleton rows={6} />}>
        <Movements searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Movements({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireCoach();
  const sp = await searchParams;
  const onlyMissing = sp.missing === "1";
  const q = typeof sp.q === "string" ? sp.q.trim().toLowerCase() : "";
  let list = await db
    .select()
    .from(schema.movements)
    .where(onlyMissing ? isNull(schema.movements.videoUrl) : undefined)
    .orderBy(asc(schema.movements.name));
  if (q) list = list.filter((m) => m.slug.includes(q));
  const missingCount = (await db.select({ id: schema.movements.id }).from(schema.movements).where(isNull(schema.movements.videoUrl))).length;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <form className="flex-1">
            <Input name="q" placeholder="Search movements…" defaultValue={q} />
            {onlyMissing && <input type="hidden" name="missing" value="1" />}
          </form>
          <Link href={onlyMissing ? "/coach/movements" : "/coach/movements?missing=1"}>
            <Pill tone={onlyMissing ? "warn" : "neutral"}>Missing demo ({missingCount})</Pill>
          </Link>
        </div>
        {list.map((m) => (
          <details key={m.id} className="rounded-2xl border border-line bg-surface p-3">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2">
              <span>
                <span className="font-medium">{m.name}</span>
                {m.category && <span className="ml-2 text-xs text-muted">{m.category}</span>}
              </span>
              <DemoLink url={m.videoUrl} />
            </summary>
            <ActionForm action={saveMovementAction} className="mt-3">
              <input type="hidden" name="id" value={m.id} />
              <MovementFields m={m} />
            </ActionForm>
          </details>
        ))}
        {list.length === 0 && <p className="text-sm text-muted">Nothing here.</p>}
      </div>
      <Card className="h-fit">
        <h2 className="mb-3 font-semibold">Add movement</h2>
        <ActionForm action={saveMovementAction} submitLabel="Add" resetOnSuccess>
          <MovementFields />
        </ActionForm>
      </Card>
    </div>
  );
}

function MovementFields({ m }: { m?: typeof schema.movements.$inferSelect }) {
  return (
    <>
      <Field label="Name"><Input name="name" defaultValue={m?.name} required /></Field>
      <Field label="Demo video link" hint="YouTube (unlisted is fine), Instagram, or any video URL">
        <Input name="videoUrl" type="url" defaultValue={m?.videoUrl ?? ""} placeholder="https://youtu.be/…" />
      </Field>
      <Field label="Category"><Input name="category" defaultValue={m?.category ?? ""} placeholder="Squat, Pull, Engine…" /></Field>
      <Field label="Coaching cues"><Input name="cues" defaultValue={m?.cues ?? ""} /></Field>
    </>
  );
}
