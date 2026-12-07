import { Suspense } from "react";
import type { Metadata } from "next";
import { requireAthlete } from "@/lib/auth";
import { logoutAction, changePasswordAction } from "@/app/actions/auth";
import { ActionForm } from "@/components/action-form";
import { Button, Card, Field, Input, PageTitle, Skeleton } from "@/components/ui";

export const metadata: Metadata = { title: "Account" };

export default function AccountPage() {
  return (
    <Suspense fallback={<Skeleton rows={2} />}>
      <Account />
    </Suspense>
  );
}

async function Account() {
  const me = await requireAthlete();
  return (
    <div className="space-y-4">
      <PageTitle title="Account" subtitle={`${me.name} · ${me.email}`} />
      <Card>
        <h2 className="mb-3 font-semibold">Change password</h2>
        <ActionForm action={changePasswordAction} submitLabel="Update password" resetOnSuccess>
          <Field label="Current password"><Input name="current" type="password" autoComplete="current-password" required /></Field>
          <Field label="New password"><Input name="next" type="password" autoComplete="new-password" minLength={8} required /></Field>
        </ActionForm>
      </Card>
      <Card className="text-sm text-muted">
        Tip: add this page to your home screen (Share → Add to Home Screen) to open it like an app.
      </Card>
      <form action={logoutAction}>
        <Button variant="secondary" className="w-full">Sign out</Button>
      </form>
    </div>
  );
}
