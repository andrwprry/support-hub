import { z } from "zod";
import { list } from "./common";

export const GapType = z.enum(["missing", "outdated", "unclear", "contradictory", "product_gap"]);
export type GapType = z.infer<typeof GapType>;

export const GapStatus = z.enum(["open", "addressed", "dismissed"]);
export type GapStatus = z.infer<typeof GapStatus>;

export const Severity = z.enum(["low", "medium", "high"]);
export type Severity = z.infer<typeof Severity>;

/** A gap proposed by one investigation; merged into gaps later (Phase 2). */
export const GapCandidate = z.object({
  type: GapType,
  title: z.string().min(1).max(200),
  notes: z.string().max(1000),
  productArea: z.string().max(80).optional(),
  relatedArticleIds: list(z.string().max(256), 10),
  severity: Severity,
});
export type GapCandidate = z.infer<typeof GapCandidate>;
