import Link from "next/link";
import { logoutAction } from "@/app/actions/auth";
import { CoachNav } from "./nav";


export default function CoachLayout({ children }: LayoutProps<"/coach">) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="pt-safe sticky top-0 z-20 border-b border-line bg-bg/95 backdrop-blur">
        {/* Phones: logo + sign out on one row, the menu on its own full-width row. Desktop: one row. */}
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <Link href="/coach" className="text-lg font-black tracking-tight">
            CARBON<span className="text-brand">.</span>
            <span className="ml-2 text-xs font-medium text-muted">Coach</span>
          </Link>
          <form action={logoutAction} className="ml-auto md:order-last md:ml-0">
            <button className="text-sm text-muted hover:text-ink">Sign out</button>
          </form>
          <CoachNav />
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
    </div>
  );
}
