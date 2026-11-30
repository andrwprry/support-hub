import { z } from "zod";
import { FindingId, list } from "./common";
import { Concept, ConfigurationStatus } from "./application";
import { Finding, ModelFinding } from "./findings";
import { GapCandidate } from "./gaps";
import { Account } from "./records";

export const Outcome = z.enum(["reply_ready", "check_configuration", "needs_clarification", "escalate"]);
export type Outcome = z.infer<typeof Outcome>;

export const Confidence = z.enum(["high", "medium", "low"]);
export type Confidence = z.infer<typeof Confidence>;

const VerifyItem = z.object({ item: z.string().min(1).max(300), relatedFindings: list(FindingId, 10) });
const ChecklistStep = z.object({
  step: z.string().min(1).max(300),
  priority: z.number().int().min(1).max(20),
  relatedFindings: list(FindingId, 10),
});
const Draft = z.object({ body: z.string().min(1).max(6000), reliesOn: list(FindingId, 30) });

/** Fields shared by what the model returns and what we store. */
const InvestigationCore = {
  outcome: Outcome,
  confidence: Confidence,
  summary: z.string().min(1).max(1200),
  verifyBeforeReplying: list(VerifyItem, 15),
  unknowns: list(z.string().min(1).max(300), 15),
  checklist: list(ChecklistStep, 20),
  draft: Draft.nullable(),
  commitments: list(FindingId, 10),
  gapCandidates: list(GapCandidate, 5),
};

/** Every finding id referenced anywhere in the result must exist; basedOn may only point backwards. */
function checkFindingRefs(
  r: { findings: { id: string; basedOn: string[] }[]; verifyBeforeReplying: { relatedFindings: string[] }[];
       checklist: { relatedFindings: string[] }[]; draft: { reliesOn: string[] } | null; commitments: string[];
       configuration?: { findings: string[] } },
  ctx: z.RefinementCtx,
) {
  const order = new Map(r.findings.map((f, i) => [f.id, i] as const));
  if (order.size !== r.findings.length) ctx.addIssue({ code: "custom", path: ["findings"], message: "duplicate finding ids" });
  r.findings.forEach((f, i) =>
    f.basedOn.forEach((b) => {
      const j = order.get(b);
      if (j === undefined || j >= i)
        ctx.addIssue({ code: "custom", path: ["findings", i, "basedOn"], message: `basedOn ${b} must reference an earlier finding` });
    }),
  );
  const refs: [string, string[]][] = [
    ["verifyBeforeReplying", r.verifyBeforeReplying.flatMap((v) => v.relatedFindings)],
    ["checklist", r.checklist.flatMap((c) => c.relatedFindings)],
    ["draft", r.draft?.reliesOn ?? []],
    ["commitments", r.commitments],
    ["configuration", r.configuration?.findings ?? []],
  ];
  for (const [path, ids] of refs)
    for (const id of ids)
      if (!order.has(id)) ctx.addIssue({ code: "custom", path: [path], message: `unknown finding ${id}` });
}

/** What the investigation agent must return. Kept small: trustworthy fields are added by app code. */
export const ModelInvestigationOutput = z
  .object({
    ...InvestigationCore,
    findings: list(ModelFinding, 30),
    configurationFindings: list(FindingId, 15),
  })
  .superRefine((r, ctx) => checkFindingRefs({ ...r, configuration: { findings: r.configurationFindings } }, ctx));
export type ModelInvestigationOutput = z.infer<typeof ModelInvestigationOutput>;

export const ConfigurationBlock = z.object({
  status: ConfigurationStatus,
  statusReason: z.string().max(300).optional(),
  findings: list(FindingId, 15),
  unsupportedConcepts: list(Concept, 8),
});
export type ConfigurationBlock = z.infer<typeof ConfigurationBlock>;

export const SourceSearched = z.object({
  tool: z.string().max(64),
  connector: z.string().max(64),
  query: z.string().max(300).optional(),
  resultCount: z.number().int().nonnegative(),
  calledAt: z.iso.datetime({ offset: true }),
});

export const DraftFlag = z.object({
  kind: z.enum([
    "pricing_or_deal", "commercial_term", "other_customer", "foreign_email", "link_not_allowed",
    "internal_link", "internal_reference", "brand_voice", "relies_on_inference",
  ]),
  /** "block" prevents posting until edited or acknowledged; "warn" is advisory. */
  severity: z.enum(["block", "warn"]),
  message: z.string().max(300),
  excerpt: z.string().max(200).optional(),
});
export type DraftFlag = z.infer<typeof DraftFlag>;

/** Header and account panel data, rendered straight from connector records (never from the model). */
export const InvestigationContext = z.object({
  ticket: z.object({
    id: z.string(), subject: z.string(), status: z.string(), priority: z.string(),
    requesterName: z.string(), createdAt: z.iso.datetime({ offset: true }),
  }),
  account: Account.nullable(),
});
export type InvestigationContext = z.infer<typeof InvestigationContext>;

/** The stored, rendered investigation result. */
export const InvestigationResult = z
  .object({
    ...InvestigationCore,
    findings: list(Finding, 30),
    configuration: ConfigurationBlock,
    sourcesSearched: list(SourceSearched, 100),
    draftChecks: list(DraftFlag, 50),
    context: InvestigationContext,
    simulated: z.boolean(),
  })
  .superRefine((r, ctx) => checkFindingRefs(r, ctx));
export type InvestigationResult = z.infer<typeof InvestigationResult>;
