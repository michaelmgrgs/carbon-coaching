import { Field, Input, Select, Textarea } from "@/components/ui";

type Defaults = {
  goal?: string | null;
  delivery?: string | null;
  bodyweightKg?: number | null;
  injuries?: string | null;
  notes?: string | null;
};

export function AthleteProfileFields({ d = {} }: { d?: Defaults }) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Main goal">
          <Input name="goal" defaultValue={d.goal ?? ""} placeholder="HYROX race, hypertrophy, CrossFit…" />
        </Field>
        <Field label="Coaching type">
          <Select name="delivery" defaultValue={d.delivery ?? "online"}>
            <option value="online">Online</option>
            <option value="onground">On-ground (at the gym)</option>
          </Select>
        </Field>
        <Field label="Bodyweight (kg)" hint="Used for strength badges">
          <Input name="bodyweightKg" type="number" step="0.1" inputMode="decimal" defaultValue={d.bodyweightKg ?? ""} />
        </Field>
      </div>
      <Field label="Injuries / limitations">
        <Textarea name="injuries" defaultValue={d.injuries ?? ""} />
      </Field>
      <Field label="Coach notes" hint="Private: athletes don't see this">
        <Textarea name="notes" defaultValue={d.notes ?? ""} />
      </Field>
    </>
  );
}
