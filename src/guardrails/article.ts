/**
 * Article guardrails (Stage 2 §4.4, §6.3, threat T6). Deterministic, outside the model:
 *  - every claim's citations are resolved like findings (unfetched sources dropped, quotes checked)
 *  - a claim with no valid source is "unsupported"
 *  - a claim supported only by customer-written text is "customer_only_support"
 *  - the rendered article is checked for other customers, pricing, internal links and ticket ids
 * Approval is blocked until flagged claims are removed or explicitly kept, and text problems fixed.
 */
import type { ArticleClaim, ArticleDraft, BlockKind, ClaimFlag, DraftFlag, ModelArticleDraft } from "@/domain";
import type { SourceRegistry } from "@/scope/registry";
import { resolveEvidence } from "./citations";
import { checkDraft } from "./draft";

export function claimFlags(kind: BlockKind, c: Pick<ArticleClaim, "sources">): ClaimFlag[] {
  if (kind === "heading") return [];
  if (c.sources.length === 0) return ["unsupported"];
  if (c.sources.every((s) => s.authoredBy === "customer")) return ["customer_only_support"];
  return [];
}

export function resolveArticleBlocks(model: ModelArticleDraft, registry: SourceRegistry): ArticleDraft["blocks"] {
  const resolved = resolveEvidence(model.blocks.flatMap((b) => b.claims), registry);
  const byId = new Map(resolved.map((c) => [c.id, c]));
  return model.blocks.map((b) => ({
    kind: b.kind,
    claims: b.claims.map((c) => {
      const r = byId.get(c.id)!;
      return { ...r, flags: claimFlags(b.kind, r), acknowledged: false, removed: false };
    }),
  }));
}

/** Markdown for the help center. Citation markers are never published; removed claims are skipped. */
export function renderMarkdown(title: string, blocks: ArticleDraft["blocks"]): string {
  let out = `# ${title}`;
  let step = 0;
  for (const b of blocks) {
    const text = b.claims.filter((c) => !c.removed).map((c) => c.text.trim()).join(" ");
    if (!text) continue;
    if (b.kind === "step") {
      // Consecutive steps form one numbered list.
      out += `${step === 0 ? "\n\n" : "\n"}${++step}. ${text}`;
      continue;
    }
    step = 0;
    out += "\n\n" + (b.kind === "heading" ? `## ${text}` : b.kind === "note" ? `> **Note:** ${text}` : text);
  }
  return out;
}

export function checkArticleText(i: { markdown: string; companies: { name: string; domain: string }[]; helpCenterPrefix: string; internalUrls: string[] }): DraftFlag[] {
  return checkDraft({
    body: i.markdown, reliesOn: [], findings: [], account: null, otherAccounts: i.companies, ticketId: "",
    allowedLinkPrefixes: [i.helpCenterPrefix], internalUrls: i.internalUrls,
  })
    // Public articles must never reference tickets.
    .map((f) => (f.kind === "internal_reference" ? { ...f, severity: "block" as const, message: f.message.replace("which the customer may not be able to see", "an internal ticket; public articles can't reference tickets") } : f));
}

export function approvalBlockers(d: Pick<ArticleDraft, "blocks" | "textFlags">): string[] {
  const reasons: string[] = [];
  const pending = d.blocks.flatMap((b) => b.claims).filter((c) => !c.removed && c.flags.length > 0 && !c.acknowledged);
  if (pending.length) reasons.push(`${pending.length} flagged claim${pending.length > 1 ? "s" : ""} to remove or keep`);
  const blocking = d.textFlags.filter((f) => f.severity === "block");
  if (blocking.length) reasons.push(`${blocking.length} text problem${blocking.length > 1 ? "s" : ""} (remove the claims that cause ${blocking.length > 1 ? "them" : "it"})`);
  if (!d.blocks.some((b) => b.kind !== "heading" && b.claims.some((c) => !c.removed))) reasons.push("the article has no content");
  return reasons;
}
