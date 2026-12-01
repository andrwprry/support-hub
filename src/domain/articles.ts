import { z } from "zod";
import { ClaimId, EvidenceType, SourceId, Timestamp, list } from "./common";
import { SourceRef } from "./sources";
import { CitationStatus } from "./findings";
import { DraftFlag } from "./investigation";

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
export type ModelArticleClaim = z.infer<typeof ModelArticleClaim>;

export const BlockKind = z.enum(["heading", "paragraph", "step", "note"]);
export type BlockKind = z.infer<typeof BlockKind>;
export const ModelArticleBlock = z.object({ kind: BlockKind, claims: list(ModelArticleClaim, 20).min(1) });

/** What the drafting agent submits. */
export const ModelArticleDraft = z
  .object({
    mode: z.enum(["new", "edit"]),
    /** Required for "edit": the article being changed. */
    targetArticleId: z.string().max(128).optional(),
    title: z.string().min(1).max(200),
    summaryOfChanges: z.string().min(1).max(1000),
    blocks: list(ModelArticleBlock, 80).min(1),
  })
  .superRefine((d, ctx) => {
    if (d.mode === "edit" && !d.targetArticleId) ctx.addIssue({ code: "custom", path: ["targetArticleId"], message: "edits need the target article id" });
    const ids = d.blocks.flatMap((b) => b.claims.map((c) => c.id));
    if (new Set(ids).size !== ids.length) ctx.addIssue({ code: "custom", path: ["blocks"], message: "duplicate claim ids" });
  });
export type ModelArticleDraft = z.infer<typeof ModelArticleDraft>;

export const ClaimFlag = z.enum(["unsupported", "customer_only_support"]);
export type ClaimFlag = z.infer<typeof ClaimFlag>;

export const ArticleClaim = ModelClaimShape.extend({
  sources: list(SourceRef, 10),
  citationStatus: CitationStatus,
  originalEvidenceType: EvidenceType,
  retrievedAt: Timestamp.nullable(),
  flags: list(ClaimFlag, 2),
  /** A reviewer kept a flagged claim on purpose. */
  acknowledged: z.boolean(),
  /** A reviewer removed the claim; it is not rendered or published. */
  removed: z.boolean(),
});
export type ArticleClaim = z.infer<typeof ArticleClaim>;

export const ArticleDraft = z.object({
  mode: z.enum(["new", "edit"]),
  targetArticle: z.object({ id: z.string(), title: z.string(), url: z.string(), body: z.string() }).nullable(),
  title: z.string().min(1).max(200),
  summaryOfChanges: z.string().max(1000),
  blocks: list(z.object({ kind: BlockKind, claims: list(ArticleClaim, 20) }), 80),
  /** Checks on the rendered text (other customers, pricing, internal links...). */
  textFlags: list(DraftFlag, 50),
  markdown: z.string(),
  simulated: z.boolean(),
});
export type ArticleDraft = z.infer<typeof ArticleDraft>;
