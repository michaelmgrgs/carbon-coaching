import { Suspense } from "react";
import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireCoach } from "@/lib/auth";
import { formatDay } from "@/lib/dates";
import { ActionForm, ConfirmButton } from "@/components/action-form";
import { Card, Field, Input, PageTitle, Skeleton } from "@/components/ui";
import { createApiKeyAction, revokeApiKeyAction } from "../actions";
import { changePasswordAction } from "@/app/actions/auth";

export const metadata: Metadata = { title: "Claude & API" };

export default function SettingsPage() {
  return (
    <>
      <PageTitle title="Claude & API" subtitle="Let Claude push the plans it writes straight into the platform." />
      <Suspense fallback={<Skeleton rows={3} />}>
        <Settings />
      </Suspense>
    </>
  );
}

async function Settings() {
  const coach = await requireCoach();
  const keys = await db
    .select()
    .from(schema.apiKeys)
    .where(eq(schema.apiKeys.coachId, coach.id))
    .orderBy(desc(schema.apiKeys.createdAt));
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="space-y-4">
        <h2 className="font-semibold">How it works</h2>
        <ol className="list-decimal space-y-2 pl-5 text-sm text-muted">
          <li>Create an API key below and put it in the project&apos;s <code className="text-ink">.env.local</code> as <code className="text-ink">PLATFORM_API_KEY</code>.</li>
          <li>Ask Claude: <i>&quot;use athlete-coach to write a 4-week HYROX plan for sara@example.com and push it&quot;</i>.</li>
          <li>Claude writes the plan as JSON and runs <code className="text-ink">npm run push-program</code>. It arrives here as a <b>draft</b>.</li>
          <li>Review it under Programs, then press <b>Publish to athlete</b>.</li>
        </ol>
        <p className="text-xs text-muted">Format reference: <code>docs/PROGRAM_FORMAT.md</code>. API: <code>POST /api/v1/coach/programs/import</code>.</p>
      </Card>
      <Card className="space-y-4">
        <h2 className="font-semibold">API keys</h2>
        <ul className="space-y-2">
          {keys.map((k) => (
            <li key={k.id} className="flex items-center justify-between gap-2 rounded-xl bg-surface-2 px-3 py-2 text-sm">
              <span>
                <span className="font-medium">{k.name}</span>{" "}
                <code className="text-xs text-muted">{k.prefix}…</code>
                <span className="block text-xs text-muted">
                  Created {formatDay(k.createdAt.toISOString().slice(0, 10))}
                  {k.lastUsedAt && ` · last used ${formatDay(k.lastUsedAt.toISOString().slice(0, 10))}`}
                </span>
              </span>
              <ConfirmButton action={revokeApiKeyAction} fields={{ id: k.id }} label="Revoke" variant="danger" confirm="Revoke this key? Anything using it stops working." />
            </li>
          ))}
          {keys.length === 0 && <li className="text-sm text-muted">No keys yet.</li>}
        </ul>
        <ActionForm action={createApiKeyAction} submitLabel="Create key">
          <Field label="Key name"><Input name="name" defaultValue="Claude" /></Field>
        </ActionForm>
      </Card>
      <Card>
        <h2 className="mb-3 font-semibold">Your password</h2>
        <ActionForm action={changePasswordAction} submitLabel="Change password" resetOnSuccess>
          <Field label="Current password"><Input name="current" type="password" autoComplete="current-password" required /></Field>
          <Field label="New password"><Input name="next" type="password" autoComplete="new-password" minLength={8} required /></Field>
        </ActionForm>
      </Card>
    </div>
  );
}
