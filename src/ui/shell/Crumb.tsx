"use client";

import { usePathname } from "next/navigation";
import { pageLabel } from "./nav";

export function Crumb() {
  return <span className="truncate font-semibold text-text">{pageLabel(usePathname())}</span>;
}
