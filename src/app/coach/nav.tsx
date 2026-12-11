"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/ui";

const nav = [
  { href: "/coach", label: "Athletes" },
  { href: "/coach/programs", label: "Programs" },
  { href: "/coach/movements", label: "Movements" },
  { href: "/coach/settings", label: "Claude & API", short: "API" },
];

function isActive(href: string, path: string) {
  // "Athletes" covers the dashboard and every athlete page.
  if (href === "/coach") return path === "/coach" || path.startsWith("/coach/athletes");
  return path.startsWith(href);
}

/** The highlight depends on the URL, so it streams in; the plain menu shows first. */
export function CoachNav() {
  return (
    <Suspense fallback={<Links path="" />}>
      <ActiveLinks />
    </Suspense>
  );
}

function ActiveLinks() {
  return <Links path={usePathname()} />;
}

function Links({ path }: { path: string }) {
  return (
    <nav className="order-last grid w-full grid-cols-4 gap-1 md:order-none md:flex md:w-auto md:flex-1">
      {nav.map((n) => {
        const active = isActive(n.href, path);
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={active ? "page" : undefined}
            className={cx(
              "whitespace-nowrap rounded-lg px-1 py-2 text-center text-[13px] transition-colors md:px-3 md:py-1.5 md:text-sm",
              active ? "bg-brand/15 font-semibold text-brand" : "text-muted hover:bg-surface-2 hover:text-ink",
            )}
          >
            <span className="md:hidden">{n.short ?? n.label}</span>
            <span className="hidden md:inline">{n.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
