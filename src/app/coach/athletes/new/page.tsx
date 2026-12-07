import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { Card, Field, Input, PageTitle } from "@/components/ui";
import { createAthleteAction } from "../../actions";
import { AthleteProfileFields } from "../athlete-fields";

export const metadata: Metadata = { title: "Add athlete" };

export default function NewAthletePage() {
  return (
    <div className="max-w-2xl">
      <PageTitle title="Add athlete" subtitle="Creates their login. You'll get a temporary password to send them." />
      <Card>
        <ActionForm action={createAthleteAction} submitLabel="Create athlete">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Full name">
              <Input name="name" required />
            </Field>
            <Field label="Email">
              <Input name="email" type="email" required />
            </Field>
          </div>
          <AthleteProfileFields />
        </ActionForm>
      </Card>
    </div>
  );
}
