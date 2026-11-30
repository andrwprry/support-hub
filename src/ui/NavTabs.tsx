"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/investigate", label: "Investigate" },
  { href: "/gaps", label: "Gaps" },
  { href: "/settings", label: "Settings" },
] as const;

export function NavTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="flex gap-1">
      {TABS.map((t) => {
        const active = pathname.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-md px-3 py-1.5 text-sm ${
              active ? "bg-accent text-accent-text" : "text-muted hover:text-text"
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
