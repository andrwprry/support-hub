import { z } from "zod";
import { EvidenceType, FindingId, SourceId, Timestamp, list } from "./common";
import { SourceRef } from "./sources";

const ModelFindingShape = z.object({
  id: FindingId,
  statement: z.string().min(1).max(600),
  evidenceType: EvidenceType,
  sourceIds: list(SourceId, 10),
  quote: z.string().min(1).max(500).optional(),
  basedOn: list(FindingId, 10),
});

/** What the model returns for each finding. */
export const ModelFinding = ModelFindingShape.superRefine((f, ctx) => {
  if (f.evidenceType === "retrieved") {
    if (f.sourceIds.length === 0)
      ctx.addIssue({ code: "custom", path: ["sourceIds"], message: "retrieved findings must cite a source" });
    if (!f.quote) ctx.addIssue({ code: "custom", path: ["quote"], message: "retrieved findings must include a quote" });
  } else if (f.basedOn.length + f.sourceIds.length === 0) {
    ctx.addIssue({ code: "custom", path: ["basedOn"], message: "inferred findings must say what they are based on" });
  }
  if (f.basedOn.includes(f.id))
    ctx.addIssue({ code: "custom", path: ["basedOn"], message: "a finding cannot be based on itself" });
});
export type ModelFinding = z.infer<typeof ModelFinding>;

export const CitationStatus = z.enum(["verified", "source_not_fetched", "quote_not_found", "not_applicable"]);
export type CitationStatus = z.infer<typeof CitationStatus>;

/** A finding after app-side resolution (see guardrails/citations). This is what is stored and rendered. */
export const Finding = ModelFindingShape.extend({
  sources: list(SourceRef, 10),
  retrievedAt: Timestamp.nullable(),
  citationStatus: CitationStatus,
  originalEvidenceType: EvidenceType,
}).superRefine((f, ctx) => {
  if (f.citationStatus === "verified" && f.evidenceType !== "retrieved")
    ctx.addIssue({ code: "custom", path: ["citationStatus"], message: "only retrieved findings can be verified" });
  if (f.evidenceType === "retrieved" && f.citationStatus !== "verified")
    ctx.addIssue({ code: "custom", path: ["evidenceType"], message: "unverified findings must be shown as inferred" });
  const resolved = new Set(f.sources.map((s) => s.id));
  if (f.sourceIds.some((id) => !resolved.has(id)))
    ctx.addIssue({ code: "custom", path: ["sources"], message: "every cited source id must be resolved" });
});
export type Finding = z.infer<typeof Finding>;
