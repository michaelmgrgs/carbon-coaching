import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="text-3xl font-black tracking-tight">
            CARBON<span className="text-brand">.</span>
          </div>
          <p className="mt-1 text-sm text-muted">Coaching</p>
        </div>
        <LoginForm />
        <p className="mt-6 text-center text-xs text-muted">
          No account yet? Ask your coach to set one up for you.
        </p>
      </div>
    </main>
  );
}
