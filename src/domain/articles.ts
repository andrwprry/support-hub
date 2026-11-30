import { z } from "zod";
import { ClaimId, EvidenceType, SourceId, list } from "./common";
import { SourceRef } from "./sources";
import { CitationStatus } from "./findings";

const ModelClaimShape = z.object({
  id: ClaimId,
  text: z.string().min(1).max(1500),
  evidenceType: EvidenceType,
  sourceIds: list(SourceId, 10),
  quote: z.string().min(1).max(500).optional(),
  basedOn: list(ClaimId, 10),
});

/** Article claims may be unsupported (that is flagged, not rejected), so only the retrieved rule is enforced here. */
export const ModelArticleClaim = ModelClaimShape.superRefine((c, ctx) => {
  if (c.evidenceType === "retrieved" && (c.sourceIds.length === 0 || !c.quote))
    ctx.addIssue({ code: "custom", message: "retrieved claims need a source and a quote" });
});

export const BlockKind = z.enum(["heading", "paragraph", "step", "note"]);
export const ModelArticleBlock = z.object({ kind: BlockKind, claims: list(ModelArticleClaim, 20) });

export const ModelArticleDraft = z.object({
  title: z.string().min(1).max(200),
  blocks: list(ModelArticleBlock, 80),
});
export type ModelArticleDraft = z.infer<typeof ModelArticleDraft>;

export const ClaimFlag = z.enum(["unsupported", "customer_only_support"]);

export const ArticleClaim = ModelClaimShape.extend({
  sources: list(SourceRef, 10),
  citationStatus: CitationStatus,
  originalEvidenceType: EvidenceType,
  flags: list(ClaimFlag, 2),
  acknowledged: z.boolean(),
});
export type ArticleClaim = z.infer<typeof ArticleClaim>;

export const ArticleDraft = z.object({
  title: z.string().min(1).max(200),
  blocks: list(z.object({ kind: BlockKind, claims: list(ArticleClaim, 20) }), 80),
});
export type ArticleDraft = z.infer<typeof ArticleDraft>;
