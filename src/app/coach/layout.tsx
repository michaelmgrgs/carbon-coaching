import Link from "next/link";
import { logoutAction } from "@/app/actions/auth";

const nav = [
  { href: "/coach", label: "Athletes" },
  { href: "/coach/programs", label: "Programs" },
  { href: "/coach/movements", label: "Movements" },
  { href: "/coach/settings", label: "Claude & API" },
];

export default function CoachLayout({ children }: LayoutProps<"/coach">) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-20 border-b border-line bg-bg/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3">
          <Link href="/coach" className="text-lg font-black tracking-tight">
            CARBON<span className="text-brand">.</span>
            <span className="ml-2 text-xs font-medium text-muted">Coach</span>
          </Link>
          <nav className="-mx-1 flex flex-1 gap-1 overflow-x-auto">
            {nav.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                className="whitespace-nowrap rounded-lg px-3 py-1.5 text-sm text-muted hover:bg-surface-2 hover:text-ink"
              >
                {n.label}
              </Link>
            ))}
          </nav>
          <form action={logoutAction}>
            <button className="text-sm text-muted hover:text-ink">Sign out</button>
          </form>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
    </div>
  );
}
