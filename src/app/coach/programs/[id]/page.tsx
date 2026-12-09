import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireCoach } from "@/lib/auth";
import { formatDay } from "@/lib/dates";
import { formatPrescription } from "@/lib/format";
import { getProgramTree } from "@/lib/services/programs";
import { ActionForm, ConfirmButton } from "@/components/action-form";
import { Card, DemoLink, Field, Input, PageTitle, Pill, Select, Skeleton, Textarea, cx } from "@/components/ui";
import { BlockFields, DAY_NAMES, ItemFields, WorkoutFields } from "./fields";
import { SortableBlocks } from "./sortable-blocks";
import {
  addBlockAction,
  addItemAction,
  addWorkoutAction,
  deleteBlockAction,
  deleteItemAction,
  deleteProgramAction,
  deleteWorkoutAction,
  duplicateWeekAction,
  moveAction,
  updateBlockAction,
  updateItemAction,
  updateWorkoutAction,
  setProgramStatusAction,
  updateProgramAction,
} from "../../actions";

export default function ProgramBuilderPage({ params }: PageProps<"/coach/programs/[id]">) {
  return (
    <Suspense fallback={<Skeleton rows={6} />}>
      <Builder params={params} />
    </Suspense>
  );
}

async function Builder({ params }: { params: Promise<{ id: string }> }) {
  await requireCoach();
  const { id } = await params;
  const tree = await getProgramTree(id);
  if (!tree) notFound();
  const { program, workouts } = tree;
  const athlete = await db.query.users.findFirst({ where: eq(schema.users.id, program.athleteId) });
  const movements = await db
    .select({ name: schema.movements.name })
    .from(schema.movements)
    .orderBy(asc(schema.movements.name));
  const weeks = Array.from({ length: program.weeks }, (_, i) => i + 1);
  const missingVideo = new Set(
    workouts.flatMap((w) => w.blocks.flatMap((b) => b.items.filter((i) => !i.movement.videoUrl).map((i) => i.movement.name))),
  );

  return (
    <div className="space-y-6">
      <datalist id="movement-list">
        {movements.map((m) => (
          <option key={m.name} value={m.name} />
        ))}
      </datalist>

      <PageTitle
        title={program.title}
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <Link href={`/coach/athletes/${program.athleteId}`} className="hover:text-brand">
              {athlete?.name}
            </Link>
            · starts {formatDay(program.startDate, { long: true })} · {program.weeks} weeks
            <Pill tone={program.status === "active" ? "ok" : program.status === "draft" ? "warn" : "neutral"}>
              {program.status}
            </Pill>
            {program.source !== "manual" && <Pill tone="brand">from Claude</Pill>}
          </span>
        }
        action={
          <div className="flex flex-wrap gap-2">
            {program.status !== "active" && (
              <ConfirmButton
                action={setProgramStatusAction}
                fields={{ id: program.id, status: "active" }}
                label="Publish to athlete"
                variant="primary"
                confirm="Publish this plan? The athlete will see it, and any other active plan of theirs will be marked completed."
              />
            )}
            {program.status === "active" && (
              <ConfirmButton action={setProgramStatusAction} fields={{ id: program.id, status: "draft" }} label="Unpublish" variant="secondary" />
            )}
            {program.status === "active" && (
              <ConfirmButton action={setProgramStatusAction} fields={{ id: program.id, status: "completed" }} label="Mark completed" variant="secondary" />
            )}
            <ConfirmButton
              action={deleteProgramAction}
              fields={{ id: program.id }}
              label="Delete"
              variant="danger"
              confirm="Delete this program and every log against it? This can't be undone."
            />
          </div>
        }
      />

      {program.status === "draft" && (
        <Card className="border-warn/40 bg-warn/5 text-sm">
          This plan is a <b>draft</b>: the athlete can&apos;t see it yet. Review it, then press <b>Publish to athlete</b>.
        </Card>
      )}
      {missingVideo.size > 0 && (
        <Card className="text-sm">
          <span className="text-warn">Missing demo links:</span> {[...missingVideo].join(", ")}.{" "}
          <Link href="/coach/movements?missing=1" className="text-brand">Add them in Movements →</Link>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <details className="rounded-2xl border border-line bg-surface p-4">
          <summary className="cursor-pointer font-semibold">Plan details</summary>
          <ActionForm action={updateProgramAction} className="mt-3">
            <input type="hidden" name="id" value={program.id} />
            <Field label="Title"><Input name="title" defaultValue={program.title} required /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Start date"><Input name="startDate" type="date" defaultValue={program.startDate} required /></Field>
              <Field label="Weeks"><Input name="weeks" type="number" min={1} max={52} defaultValue={program.weeks} required /></Field>
            </div>
            <Field label="Goal"><Input name="goal" defaultValue={program.goal ?? ""} /></Field>
            <Field label="Notes for the athlete"><Textarea name="notes" defaultValue={program.notes ?? ""} /></Field>
          </ActionForm>
        </details>
        <details className="rounded-2xl border border-line bg-surface p-4">
          <summary className="cursor-pointer font-semibold">Copy a week</summary>
          <ActionForm action={duplicateWeekAction} submitLabel="Copy week" className="mt-3">
            <input type="hidden" name="programId" value={program.id} />
            <div className="grid grid-cols-2 gap-3">
              <Field label="From week">
                <Select name="from">{weeks.map((w) => <option key={w} value={w}>Week {w}</option>)}</Select>
              </Field>
              <Field label="To week">
                <Select name="to" defaultValue={2}>{weeks.map((w) => <option key={w} value={w}>Week {w}</option>)}</Select>
              </Field>
            </div>
          </ActionForm>
        </details>
      </div>

      {weeks.map((week) => {
        const list = workouts.filter((w) => w.week === week);
        const takenDays = list.map((w) => w.day);
        return (
          <section key={week} className="space-y-3">
            <h2 className="text-lg font-semibold">
              Week {week} <span className="text-sm font-normal text-muted">· {list.length} workouts</span>
            </h2>
            {list.map((w) => (
              <Card key={w.id} className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">{w.title}</div>
                    <div className="text-xs text-muted">
                      {DAY_NAMES[w.day - 1]} · {formatDay(w.date)}
                      {w.estMinutes && ` · ~${w.estMinutes} min`}
                    </div>
                    {w.notes && <p className="mt-1 whitespace-pre-line text-sm text-muted">{w.notes}</p>}
                  </div>
                  <ConfirmButton action={deleteWorkoutAction} fields={{ id: w.id }} label="Delete" variant="ghost" confirm={`Delete "${w.title}"?`} />
                </div>
                <EditPanel label="Edit workout">
                  <ActionForm action={updateWorkoutAction} submitLabel="Save workout">
                    <input type="hidden" name="id" value={w.id} />
                    <WorkoutFields w={w} takenDays={takenDays} />
                  </ActionForm>
                </EditPanel>

                <SortableBlocks
                  workoutId={w.id}
                  blocks={w.blocks.map((b, bi) => ({
                    id: b.id,
                    label: b.label,
                    content: (
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <span className="font-medium">{b.title}</span>
                        <span className="ml-2 text-xs text-muted">
                          {[b.type, b.format, b.timeCapMin && `cap ${b.timeCapMin} min`, b.scoreType !== "none" && `score: ${b.scoreType.replace("_", " + ")}`]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                        {b.notes && <p className="mt-1 text-xs text-muted">{b.notes}</p>}
                      </div>
                      <div className="flex items-center">
                        <MoveButtons kind="block" id={b.id} first={bi === 0} last={bi === w.blocks.length - 1} />
                        <ConfirmButton action={deleteBlockAction} fields={{ id: b.id }} label="✕" variant="ghost" confirm={`Delete block "${b.title}" and its exercises?`} />
                      </div>
                    </div>
                    ),
                    footer: (
                    <>
                    <EditPanel label="Edit block">
                      <ActionForm action={updateBlockAction} submitLabel="Save block">
                        <input type="hidden" name="id" value={b.id} />
                        <BlockFields b={b} />
                      </ActionForm>
                    </EditPanel>

                    <ul className="mt-2 divide-y divide-line/60">
                      {b.items.map((it, ii) => (
                        <li key={it.id} className="py-1.5">
                          <div className="flex flex-wrap items-center gap-2 text-sm">
                            <span className="font-medium">{it.movement.name}</span>
                            <span className="text-muted">{formatPrescription(it)}</span>
                            {it.scale && <span className="text-xs text-muted">(scale: {it.scale})</span>}
                            {it.notes && <span className="text-xs text-muted">· {it.notes}</span>}
                            <DemoLink url={it.movement.videoUrl} />
                            <span className="ml-auto flex items-center">
                              <MoveButtons kind="item" id={it.id} first={ii === 0} last={ii === b.items.length - 1} />
                              <ConfirmButton action={deleteItemAction} fields={{ id: it.id }} label="✕" variant="ghost" confirm={`Remove ${it.movement.name}?`} />
                            </span>
                          </div>
                          <EditPanel label="Edit" small>
                            <ActionForm action={updateItemAction} submitLabel="Save exercise">
                              <input type="hidden" name="id" value={it.id} />
                              <ItemFields it={it} />
                            </ActionForm>
                          </EditPanel>
                        </li>
                      ))}
                    </ul>
                    <details className="mt-2">
                      <summary className="cursor-pointer text-xs text-brand">+ Add exercise</summary>
                      <ActionForm action={addItemAction} submitLabel="Add exercise" resetOnSuccess className="mt-2">
                        <input type="hidden" name="blockId" value={b.id} />
                        <ItemFields />
                      </ActionForm>
                    </details>
                    </>
                    ),
                  }))}
                />

                <details>
                  <summary className="cursor-pointer text-sm text-brand">+ Add block</summary>
                  <ActionForm action={addBlockAction} submitLabel="Add block" resetOnSuccess className="mt-2">
                    <input type="hidden" name="workoutId" value={w.id} />
                    <BlockFields />
                  </ActionForm>
                </details>
              </Card>
            ))}

            {list.length < 7 && (
              <details className="rounded-2xl border border-dashed border-line p-4">
                <summary className="cursor-pointer text-sm text-brand">+ Add workout to week {week}</summary>
                <ActionForm action={addWorkoutAction} submitLabel="Add workout" resetOnSuccess className="mt-3">
                  <input type="hidden" name="programId" value={program.id} />
                  <input type="hidden" name="week" value={week} />
                  <WorkoutFields takenDays={takenDays} />
                </ActionForm>
              </details>
            )}
          </section>
        );
      })}
    </div>
  );
}

function EditPanel({ label, small, children }: { label: string; small?: boolean; children: React.ReactNode }) {
  return (
    <details className="group">
      <summary className={cx("cursor-pointer list-none text-muted hover:text-ink", small ? "text-[11px]" : "text-xs")}>
        <span className="group-open:hidden">✎ {label}</span>
        <span className="hidden group-open:inline">✕ Close</span>
      </summary>
      <div className="mt-2 rounded-xl border border-line bg-surface p-3">{children}</div>
    </details>
  );
}

function MoveButtons({ kind, id, first, last }: { kind: "block" | "item"; id: string; first: boolean; last: boolean }) {
  return (
    <>
      {!first && <ConfirmButton action={moveAction} fields={{ kind, id, dir: "up" }} label="↑" variant="ghost" />}
      {!last && <ConfirmButton action={moveAction} fields={{ kind, id, dir: "down" }} label="↓" variant="ghost" />}
    </>
  );
}
