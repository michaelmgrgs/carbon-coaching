"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/components/ui";

const nav = [
  { href: "/coach", label: "Athletes" },
  { href: "/coach/programs", label: "Programs" },
  { href: "/coach/movements", label: "Movements" },
  { href: "/coach/settings", label: "Claude & API" },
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
    <nav className="-mx-1 flex flex-1 gap-1 overflow-x-auto">
      {nav.map((n) => {
        const active = isActive(n.href, path);
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={active ? "page" : undefined}
            className={cx(
              "whitespace-nowrap rounded-lg px-3 py-1.5 text-sm transition-colors",
              active ? "bg-brand/15 font-semibold text-brand" : "text-muted hover:bg-surface-2 hover:text-ink",
            )}
          >
            {n.label}
          </Link>
        );
      })}
    </nav>
  );
}
