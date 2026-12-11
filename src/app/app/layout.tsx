import Link from "next/link";
import { TabBar } from "./nav";

export default function AthleteLayout({ children }: LayoutProps<"/app">) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="pt-safe sticky top-0 z-20 border-b border-line bg-bg/90 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-3">
          <Link href="/app" className="text-lg font-black tracking-tight">
            CARBON<span className="text-brand">.</span>
          </Link>
          <div className="hidden md:block">
            <TabBar />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-28 pt-5 md:pb-10">{children}</main>
      <div className="md:hidden">
        <TabBar />
      </div>
    </div>
  );
}
