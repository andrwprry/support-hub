import type { GapType, Severity } from "@/domain";

export const GAP_TYPE_LABEL: Record<GapType, string> = {
  missing: "Missing article",
  outdated: "Outdated article",
  unclear: "Unclear article",
  contradictory: "Contradictory articles",
  product_gap: "Feature request",
};

export function SeverityBadge({ severity }: { severity: Severity }) {
  const cls = severity === "high" ? "border-warning text-warning" : severity === "medium" ? "border-inferred text-inferred" : "border-border text-muted";
  return <span className={`inline-block rounded border px-1.5 py-0.5 text-xs capitalize ${cls}`}>{severity}</span>;
}
