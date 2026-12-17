"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Button, Card, DemoLink, Input, Textarea, cx } from "@/components/ui";
import { SCORE_HINTS } from "@/lib/format";
import { BlockThread } from "@/components/block-thread";
import type { ThreadMessage } from "@/lib/services/comments";
import { logWorkoutAction, type LogResult } from "../../actions";

type SetRow = { weight: string; reps: string };

export type LoggerBlock = {
  id: string;
  label: string | null;
  title: string;
  format: string | null;
  timeCapMin: number | null;
  notes: string | null;
  scoreType: string;
  score: { score: string; scaled: boolean } | null;
  thread: ThreadMessage[];
  items: {
    id: string;
    name: string;
    videoUrl: string | null;
    cues: string | null;
    prescription: string;
    scale: string | null;
    notes: string | null;
    tracksSets: boolean;
    plannedSets: number;
    defaultReps: number | null;
    logged: { weightKg: number | null; reps: number | null }[];
    last: { date: string; sets: { weightKg: number | null; reps: number | null }[] } | null;
  }[];
};

const num = (s: string) => (s.trim() === "" ? undefined : Number(s));

export function WorkoutLogger({
  workoutId,
  blocks,
  existing,
  videoEnabled,
}: {
  workoutId: string;
  blocks: LoggerBlock[];
  videoEnabled: boolean;
  existing: { rpe: number | null; durationMin: number | null; notes: string | null } | null;
}) {
  const [sets, setSets] = useState<Record<string, SetRow[]>>(() => {
    const init: Record<string, SetRow[]> = {};
    for (const b of blocks)
      for (const it of b.items) {
        if (!it.tracksSets) continue;
        const n = Math.max(it.plannedSets, it.logged.length);
        init[it.id] = Array.from({ length: n }, (_, i) => ({
          weight: it.logged[i]?.weightKg?.toString() ?? "",
          reps: it.logged[i]?.reps?.toString() ?? (existing ? "" : it.defaultReps?.toString() ?? ""),
        }));
      }
    return init;
  });
  const [scores, setScores] = useState<Record<string, { score: string; scaled: boolean }>>(() =>
    Object.fromEntries(blocks.filter((b) => b.scoreType !== "none").map((b) => [b.id, b.score ?? { score: "", scaled: false }])),
  );
  const [rpe, setRpe] = useState<number | null>(existing?.rpe ?? null);
  const [duration, setDuration] = useState(existing?.durationMin?.toString() ?? "");
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [result, setResult] = useState<LogResult | null>(null);
  const [pending, start] = useTransition();

  const updateSet = (itemId: string, i: number, patch: Partial<SetRow>) =>
    setSets((s) => ({ ...s, [itemId]: s[itemId].map((r, j) => (j === i ? { ...r, ...patch } : r)) }));

  function submit() {
    const payload = {
      rpe: rpe!,
      durationMin: num(duration),
      notes: notes || undefined,
      sets: Object.entries(sets).flatMap(([itemId, rows]) =>
        rows.map((r, i) => ({ itemId, setNumber: i + 1, weightKg: num(r.weight), reps: num(r.reps) })),
      ),
      scores: Object.entries(scores)
        .filter(([, v]) => v.score.trim())
        .map(([blockId, v]) => ({ blockId, score: v.score.trim(), scaled: v.scaled })),
    };
    start(async () => setResult(await logWorkoutAction(workoutId, payload)));
  }

  return (
    <div className="space-y-4">
      {blocks.map((b) => (
        <Card key={b.id} className="space-y-3">
          <div>
            <div className="flex items-baseline gap-2">
              {b.label && <span className="text-lg font-bold text-brand">{b.label}.</span>}
              <span className="text-lg font-semibold">{b.title}</span>
            </div>
            {(b.format || b.timeCapMin) && (
              <div className="text-sm font-medium text-ink/90">
                {[b.format, b.timeCapMin && `Time cap ${b.timeCapMin} min`].filter(Boolean).join(" · ")}
              </div>
            )}
            {b.notes && <p className="mt-1 whitespace-pre-line text-sm text-muted">{b.notes}</p>}
          </div>

          <ul className="space-y-3">
            {b.items.map((it) => (
              <li key={it.id} className="rounded-xl bg-bg p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-medium">{it.name}</div>
                    {it.prescription && <div className="text-sm text-muted">{it.prescription}</div>}
                    {it.scale && <div className="text-xs text-muted">Scale: {it.scale}</div>}
                    {it.notes && <div className="text-xs text-muted">{it.notes}</div>}
                    {it.cues && <div className="mt-1 text-xs italic text-muted">Cue: {it.cues}</div>}
                  </div>
                  <DemoLink url={it.videoUrl} />
                </div>
                {it.last && (
                  <div className="mt-2 text-xs text-muted">
                    Last time ({it.last.date}):{" "}
                    <span className="text-ink/80">
                      {it.last.sets.map((s) => `${s.weightKg ?? "BW"}×${s.reps ?? "?"}`).join(", ")}
                    </span>
                  </div>
                )}
                {it.tracksSets && (
                  <div className="mt-3 space-y-2">
                    <div className="grid grid-cols-[2.5rem_1fr_1fr] gap-2 text-[11px] uppercase tracking-wide text-muted">
                      <span>Set</span>
                      <span>kg</span>
                      <span>Reps</span>
                    </div>
                    {sets[it.id].map((r, i) => (
                      <div key={i} className="grid grid-cols-[2.5rem_1fr_1fr] items-center gap-2">
                        <span className="text-center text-sm text-muted">{i + 1}</span>
                        <Input
                          type="number"
                          inputMode="decimal"
                          step="0.5"
                          min={0}
                          value={r.weight}
                          placeholder={it.last?.sets[i]?.weightKg?.toString() ?? "kg"}
                          onChange={(e) => updateSet(it.id, i, { weight: e.target.value })}
                          aria-label={`${it.name} set ${i + 1} weight`}
                        />
                        <Input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          value={r.reps}
                          placeholder="reps"
                          onChange={(e) => updateSet(it.id, i, { reps: e.target.value })}
                          aria-label={`${it.name} set ${i + 1} reps`}
                        />
                      </div>
                    ))}
                    <button
                      type="button"
                      className="text-xs text-brand"
                      onClick={() =>
                        setSets((s) => ({ ...s, [it.id]: [...s[it.id], { weight: s[it.id].at(-1)?.weight ?? "", reps: s[it.id].at(-1)?.reps ?? "" }] }))
                      }
                    >
                      + Add set
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>

          {b.scoreType !== "none" && (
            <div className="space-y-2 rounded-xl border border-line p-3">
              <div className="text-xs font-medium uppercase tracking-wide text-muted">Your score</div>
              <Input
                value={scores[b.id].score}
                placeholder={SCORE_HINTS[b.scoreType]}
                onChange={(e) => setScores((s) => ({ ...s, [b.id]: { ...s[b.id], score: e.target.value } }))}
                aria-label={`${b.title} score`}
              />
              <label className="flex items-center gap-2 text-sm text-muted">
                <input
                  type="checkbox"
                  checked={scores[b.id].scaled}
                  onChange={(e) => setScores((s) => ({ ...s, [b.id]: { ...s[b.id], scaled: e.target.checked } }))}
                  className="accent-[var(--color-brand)]"
                />
                I scaled it
              </label>
            </div>
          )}

          <BlockThread blockId={b.id} messages={b.thread} videoEnabled={videoEnabled} viewer="athlete" />
        </Card>
      ))}

      <Card className="space-y-4">
        <div>
          <div className="mb-2 text-sm font-semibold">
            How hard was it? (RPE) <span className="text-brand">*</span>
          </div>
          <div className="grid grid-cols-10 gap-1">
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setRpe(n)}
                className={cx(
                  "h-10 rounded-lg text-sm font-medium",
                  rpe === n ? "bg-brand text-white" : "bg-surface-2 text-muted hover:text-ink",
                )}
              >
                {n}
              </button>
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[11px] text-muted">
            <span>Easy</span>
            <span>Max effort</span>
          </div>
        </div>
        <label className="block space-y-1">
          <span className="text-sm font-semibold">Minutes</span>
          <Input type="number" inputMode="numeric" min={1} value={duration} onChange={(e) => setDuration(e.target.value)} />
        </label>
        <label className="block space-y-1">
          <span className="text-sm font-semibold">Notes for your coach</span>
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="How did it feel? Any pain?" />
        </label>
        {result && !result.ok && <p className="text-sm text-bad">{result.error}</p>}
        {rpe == null && <p className="text-center text-sm text-muted">Rate the session (1–10) to finish.</p>}
        <Button className="w-full" onClick={submit} disabled={pending || rpe == null}>
          {pending ? "Saving…" : existing ? "Update workout" : "Complete workout ✓"}
        </Button>
      </Card>

      {result?.ok && <Celebration result={result} onClose={() => setResult(null)} />}
    </div>
  );
}

function Celebration({ result, onClose }: { result: Extract<LogResult, { ok: true }>; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center" role="dialog" aria-modal="true">
      <Card className="w-full max-w-sm space-y-4 text-center">
        <div className="text-5xl">{result.newMilestones[0]?.icon ?? "💪"}</div>
        <div>
          <div className="text-xl font-bold">Workout logged!</div>
          <div className="text-sm text-muted">Another one in the bank.</div>
        </div>
        {result.newPRs.length > 0 && (
          <div className="rounded-xl bg-brand/10 p-3 text-left text-sm">
            <div className="mb-1 font-semibold text-brand">📈 New personal record{result.newPRs.length > 1 ? "s" : ""}</div>
            {result.newPRs.map((p, i) => (
              <div key={i}>
                {p.movement}: {p.weightKg} kg × {p.reps}
              </div>
            ))}
          </div>
        )}
        {result.newMilestones.length > 0 && (
          <div className="space-y-2 text-left">
            {result.newMilestones.map((m) => (
              <div key={m.code} className="flex items-center gap-3 rounded-xl bg-surface-2 p-2">
                <span className="text-2xl">{m.icon}</span>
                <span className="text-sm">
                  <b>{m.title}</b>
                  <span className="block text-xs text-muted">{m.description}</span>
                </span>
              </div>
            ))}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={onClose}>Close</Button>
          <Link href="/app" className="inline-flex h-11 items-center justify-center rounded-xl bg-brand text-sm font-medium text-white">
            Home
          </Link>
        </div>
      </Card>
    </div>
  );
}
