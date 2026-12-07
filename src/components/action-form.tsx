"use client";

import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { Button, cx } from "./ui";

type State = { error?: string; ok?: string; secret?: string } | undefined;

/** A form bound to a server action that shows errors, success and one-time secrets. */
export function ActionForm({
  action,
  children,
  submitLabel = "Save",
  className,
  resetOnSuccess = false,
  submitClassName,
}: {
  action: (state: State, form: FormData) => Promise<State>;
  children: ReactNode;
  submitLabel?: string;
  className?: string;
  resetOnSuccess?: boolean;
  submitClassName?: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (resetOnSuccess && state?.ok && !state.secret) ref.current?.reset();
  }, [state, resetOnSuccess]);
  return (
    <form ref={ref} action={formAction} className={cx("space-y-3", className)}>
      {children}
      {state?.error && <p className="text-sm text-bad">{state.error}</p>}
      {state?.ok && (
        <div className="text-sm text-ok">
          {state.ok}
          {state.secret && <SecretBox value={state.secret} />}
        </div>
      )}
      <Button type="submit" disabled={pending} className={submitClassName}>
        {pending ? "Saving…" : submitLabel}
      </Button>
    </form>
  );
}

export function SecretBox({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-2 flex items-center gap-2 rounded-xl border border-line bg-bg p-2">
      <code className="flex-1 break-all font-mono text-xs text-ink">{value}</code>
      <button
        type="button"
        className="rounded-lg bg-surface-2 px-2 py-1 text-xs text-ink"
        onClick={() => {
          navigator.clipboard.writeText(value);
          setCopied(true);
        }}
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

/** A one-button form for a server action, with an optional confirm prompt. */
export function ConfirmButton({
  action,
  fields,
  label,
  confirm,
  variant = "ghost",
}: {
  action: (form: FormData) => Promise<void>;
  fields: Record<string, string>;
  label: string;
  confirm?: string;
  variant?: "ghost" | "danger" | "secondary" | "primary";
}) {
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <Button type="submit" size="sm" variant={variant}>
        {label}
      </Button>
    </form>
  );
}
