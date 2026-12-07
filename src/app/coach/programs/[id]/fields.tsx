import type { BlockItem, Movement, Workout, WorkoutBlock } from "@/db/schema";
import { Field, Input, Select, Textarea } from "@/components/ui";

// Shared by the "add" and "edit" forms in the program builder.

export const DAY_NAMES = ["Day 1", "Day 2", "Day 3", "Day 4", "Day 5", "Day 6", "Day 7"];
const BLOCK_TYPES = ["strength", "conditioning", "skill", "accessory", "core", "warmup", "cooldown"];
const SCORE_TYPES: [string, string][] = [
  ["none", "No score"],
  ["time", "Time"],
  ["rounds_reps", "Rounds + reps"],
  ["reps", "Reps"],
  ["load", "Load"],
  ["distance", "Distance"],
  ["calories", "Calories"],
];

export function WorkoutFields({ w, takenDays = [] }: { w?: Workout; takenDays?: number[] }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Field label="Day">
          <Select name="day" defaultValue={w?.day}>
            {DAY_NAMES.map((d, i) =>
              takenDays.includes(i + 1) && w?.day !== i + 1 ? null : (
                <option key={i} value={i + 1}>{d}</option>
              ),
            )}
          </Select>
        </Field>
        <Field label="Title" className="col-span-2">
          <Input name="title" defaultValue={w?.title} placeholder="Lower body strength" required />
        </Field>
        <Field label="Minutes">
          <Input name="estMinutes" type="number" min={5} defaultValue={w?.estMinutes ?? ""} />
        </Field>
      </div>
      <Field label="Notes (warm-up, coaching tips)">
        <Textarea name="notes" defaultValue={w?.notes ?? ""} rows={4} />
      </Field>
    </>
  );
}

export function BlockFields({ b }: { b?: WorkoutBlock }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Field label="Title" className="col-span-2">
          <Input name="title" defaultValue={b?.title} placeholder="Strength" required />
        </Field>
        <Field label="Type">
          <Select name="type" defaultValue={b?.type ?? "strength"}>
            {BLOCK_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </Select>
        </Field>
        <Field label="Score">
          <Select name="scoreType" defaultValue={b?.scoreType ?? "none"}>
            {SCORE_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
        </Field>
        <Field label="Format" className="col-span-2">
          <Input name="format" defaultValue={b?.format ?? ""} placeholder="EMOM 12 / AMRAP 15 / Superset × 3" />
        </Field>
        <Field label="Time cap (min)">
          <Input name="timeCapMin" type="number" min={1} defaultValue={b?.timeCapMin ?? ""} />
        </Field>
        <Field label="Label">
          <Input name="label" defaultValue={b?.label ?? ""} placeholder="A" maxLength={10} />
        </Field>
      </div>
      <Field label="Notes">
        <Textarea name="notes" defaultValue={b?.notes ?? ""} />
      </Field>
    </>
  );
}

export function ItemFields({ it }: { it?: BlockItem & { movement: Movement } }) {
  return (
    <>
      <Field label="Movement" hint="Pick from the library or type a new one. Changing it swaps the exercise.">
        <Input name="movement" list="movement-list" defaultValue={it?.movement.name} required />
      </Field>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Field label="Sets"><Input name="sets" type="number" min={1} defaultValue={it?.sets ?? ""} /></Field>
        <Field label="Reps"><Input name="reps" defaultValue={it?.reps ?? ""} placeholder="5 / 8-10 / 400m" /></Field>
        <Field label="Load type">
          <Select name="loadType" defaultValue={it?.loadType ?? "none"}>
            <option value="none">—</option>
            <option value="kg">kg</option>
            <option value="percent_1rm">% 1RM</option>
            <option value="rpe">RPE</option>
            <option value="bodyweight">Bodyweight</option>
          </Select>
        </Field>
        <Field label="Load"><Input name="loadValue" type="number" step="0.5" defaultValue={it?.loadValue ?? ""} /></Field>
        <Field label="Rest (sec)"><Input name="restSec" type="number" min={0} defaultValue={it?.restSec ?? ""} /></Field>
        <Field label="Tempo"><Input name="tempo" defaultValue={it?.tempo ?? ""} placeholder="3-1-1" /></Field>
      </div>
      <Field label="Demo video link" hint="Saved to the movement library, so it shows everywhere this exercise is used">
        <Input name="videoUrl" type="url" defaultValue={it?.movement.videoUrl ?? ""} placeholder="https://youtu.be/…" />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Scale option"><Input name="scale" defaultValue={it?.scale ?? ""} /></Field>
        <Field label="Notes"><Input name="notes" defaultValue={it?.notes ?? ""} /></Field>
      </div>
    </>
  );
}
