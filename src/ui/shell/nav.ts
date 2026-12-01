export const TABS = [
  { href: "/investigate", label: "Ticket Investigator" },
  { href: "/gaps", label: "Gaps" },
  { href: "/settings", label: "Settings" },
] as const;

export function pageLabel(pathname: string): string {
  if (pathname.startsWith("/articles")) return "Article draft";
  if (/^\/gaps\/.+/.test(pathname)) return "Gap";
  return TABS.find((t) => pathname.startsWith(t.href))?.label ?? "Ticket Investigator";
}
