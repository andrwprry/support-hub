"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { TABS } from "./nav";

/** Scoop TabBar: 2px primary underline and bold label on the active tab. */
export function TabBar() {
  const pathname = usePathname();
  const active = pathname.startsWith("/articles") ? "/gaps" : TABS.find((t) => pathname.startsWith(t.href))?.href;
  return (
    <nav aria-label="Main" className="border-b border-border bg-surface">
      <div className="mx-auto flex max-w-[1280px] overflow-x-auto px-4 sm:px-6">
        {TABS.map((t) => {
          const on = t.href === active;
          return (
            <Link key={t.href} href={t.href} aria-current={on ? "page" : undefined}
              className={`-mb-px whitespace-nowrap border-b-2 px-3.5 py-2.5 text-sm ${on ? "border-accent font-bold text-text" : "border-transparent font-medium text-muted hover:text-text"}`}>
              {t.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
