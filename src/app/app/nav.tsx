"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconBarbell, IconClipboardList, IconTrendingUp, IconUserCircle } from "@tabler/icons-react";
import { cx } from "@/components/ui";

const tabs = [
  { href: "/app", label: "Today", icon: IconBarbell },
  { href: "/app/plan", label: "Plan", icon: IconClipboardList },
  { href: "/app/progress", label: "Progress", icon: IconTrendingUp },
  { href: "/app/account", label: "Account", icon: IconUserCircle },
];

/** The tab highlight depends on the URL, so it streams in; the plain bar shows first. */
export function TabBar() {
  return (
    <Suspense fallback={<Tabs path="" />}>
      <ActiveTabs />
    </Suspense>
  );
}

function ActiveTabs() {
  return <Tabs path={usePathname()} />;
}

function Tabs({ path }: { path: string }) {
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur md:static md:border-0 md:bg-transparent md:pb-0">
      <div className="mx-auto grid max-w-md grid-cols-4 md:flex md:max-w-none md:gap-1">
        {tabs.map((t) => {
          const active = t.href === "/app" ? path === "/app" : path.startsWith(t.href) || (t.href === "/app/plan" && path.startsWith("/app/workout"));
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={active ? "page" : undefined}
              className={cx(
                "relative flex flex-col items-center gap-0.5 py-2 text-[11px] transition-colors md:flex-row md:gap-2 md:rounded-lg md:px-3 md:py-1.5 md:text-sm",
                active
                  ? "font-semibold text-brand md:bg-brand/15"
                  : "text-muted hover:text-ink md:hover:bg-surface-2",
              )}
            >
              {/* Phone: red bar on top of the active tab */}
              <span
                aria-hidden
                className={cx(
                  "absolute inset-x-5 top-0 h-0.5 rounded-full md:hidden",
                  active ? "bg-brand" : "bg-transparent",
                )}
              />
              <span
                className={cx(
                  "flex h-7 w-12 items-center justify-center rounded-full text-base md:hidden",
                  active && "bg-brand/15",
                )}
              >
                <t.icon size={22} stroke={1.75} aria-hidden />
              </span>
              {t.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
