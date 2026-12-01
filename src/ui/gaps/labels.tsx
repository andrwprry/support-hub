import { Tag } from "../Tag";
import type { GapType, Severity } from "@/domain";

export const GAP_TYPE_LABEL: Record<GapType, string> = {
  missing: "Missing article",
  outdated: "Outdated article",
  unclear: "Unclear article",
  contradictory: "Contradictory articles",
  product_gap: "Feature request",
};

export function SeverityBadge({ severity }: { severity: Severity }) {
  return <Tag tone={severity === "high" ? "red" : severity === "medium" ? "orange" : "gray"} className="capitalize">{severity}</Tag>;
}
