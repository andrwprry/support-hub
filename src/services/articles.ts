/**
 * Article drafts for documentation gaps: generate (in the background), review claim by claim,
 * approve, then publish as a draft in the help center through the confirm flow.
 */
import { and, desc, eq, sum } from "drizzle-orm";
import { diffLines } from "diff";
import { DEV_TENANT_ID } from "@/config/app";
import { TENANT_SETTINGS } from "@/config/tenant";
import { ActionError, commitPreview, createKbDraftPreview } from "@/actions/confirmed-writes";
import { runDrafting, DRAFTING_PROMPT_VERSION } from "@/ai/drafting/run";
import { ArticleDraft } from "@/domain";
import type { ArticleDraft as Draft } from "@/domain";
import { articleDrafts, gapLinks, gaps, llmCalls, toolCalls } from "@/db/schema";
import { approvalBlockers, checkArticleText, renderMarkdown } from "@/guardrails/article";
import { newId } from "@/log/calllog";
import { setGapStatus } from "./gaps";
import { runtime } from "./runtime";

export { ActionError };

export function startDraftForGap(gapId: string): string {
  const { db } = runtime();
  const gap = db.select().from(gaps).where(and(eq(gaps.id, gapId), eq(gaps.tenantId, DEV_TENANT_ID))).get();
  if (!gap) throw new ActionError("not_found", "Gap not found.");
  if (gap.type === "product_gap") throw new ActionError("not_found", "Feature requests don't get help center articles.");
  const id = newId("ad");
  const now = new Date().toISOString();
  db.insert(articleDrafts).values({ id, tenantId: DEV_TENANT_ID, gapId, draft: {}, status: "drafting", promptVersion: DRAFTING_PROMPT_VERSION, createdAt: now, updatedAt: now }).run();
  return id;
}

async function companies() {
  return (await runtime().wiring.crmLookup.listCompanies({ tenantId: DEV_TENANT_ID })).map((c) => ({ name: c.name, domain: c.domain }));
}

export async function runStoredDraft(id: string) {
  const rt = runtime();
  const row = rt.db.select().from(articleDrafts).where(eq(articleDrafts.id, id)).get();
  const gap = row?.gapId ? rt.db.select().from(gaps).where(eq(gaps.id, row.gapId)).get() : undefined;
  if (!row || !gap) return;
  const finish = (values: Partial<typeof articleDrafts.$inferInsert>) => {
    const cost = rt.db.select({ c: sum(llmCalls.costUsd) }).from(llmCalls).where(eq(llmCalls.draftId, id)).get();
    rt.db.update(articleDrafts).set({ ...values, costUsd: Number(cost?.c ?? 0), updatedAt: new Date().toISOString() }).where(eq(articleDrafts.id, id)).run();
  };
  try {
    const links = rt.db.select().from(gapLinks).where(eq(gapLinks.gapId, gap.id)).all();
    const seen = new Set<string>();
    const linkedTickets = [];
    for (const l of links) {
      if (seen.has(l.ticketId)) continue;
      seen.add(l.ticketId);
      const t = await rt.wiring.readers.helpDesk.getTicket({ tenantId: DEV_TENANT_ID, ticketId: l.ticketId, accountId: null }).catch(() => null);
      linkedTickets.push({ id: l.ticketId, subject: l.ticketSubject ?? t?.data.subject ?? l.ticketId, resolved: t?.data.status === "resolved" || t?.data.status === "closed" });
    }
    const outcome = await runDrafting(
      { tenantId: DEV_TENANT_ID, draftId: id, gap: { type: gap.type, title: gap.title, notes: gap.notes, relatedArticleIds: gap.relatedArticleIds }, linkedTickets },
      { llm: rt.llm, helpDesk: rt.wiring.readers.helpDesk, knowledgeBase: rt.wiring.readers.knowledgeBase, companies: await companies(), log: rt.log, tenant: TENANT_SETTINGS, simulated: rt.simulated },
    );
    if (outcome.status === "completed")
      finish({ status: "draft", draft: outcome.draft, mode: outcome.draft.mode, targetArticleId: outcome.draft.targetArticle?.id ?? null });
    else finish({ status: "failed", error: outcome.reason });
  } catch (e) {
    console.error("drafting failed", id, e instanceof Error ? e.name : "unknown");
    finish({ status: "failed", error: "Drafting failed unexpectedly." });
  }
}

export interface DraftView {
  id: string;
  gapId: string | null;
  gapTitle: string | null;
  status: "drafting" | "failed" | "draft" | "approved" | "published";
  error: string | null;
  costUsd: number;
  simulated: boolean;
  receiptExternalId: string | null;
  progress: { tool: string; query: string | null; resultCount: number; status: string; calledAt: string }[];
  draft: Draft | null;
  blockers: string[];
  diff: { added?: boolean; removed?: boolean; value: string }[] | null;
}

export function getDraft(id: string): DraftView | null {
  const rt = runtime();
  const row = rt.db.select().from(articleDrafts).where(and(eq(articleDrafts.id, id), eq(articleDrafts.tenantId, DEV_TENANT_ID))).get();
  if (!row) return null;
  const gap = row.gapId ? rt.db.select({ title: gaps.title }).from(gaps).where(eq(gaps.id, row.gapId)).get() : undefined;
  const parsed = ArticleDraft.safeParse(row.draft);
  const draft = parsed.success ? parsed.data : null;
  const progress = rt.db.select({ tool: toolCalls.tool, query: toolCalls.query, resultCount: toolCalls.resultCount, status: toolCalls.status, calledAt: toolCalls.calledAt })
    .from(toolCalls).where(eq(toolCalls.draftId, id)).orderBy(toolCalls.calledAt).all();
  return {
    id, gapId: row.gapId, gapTitle: gap?.title ?? null, status: row.status, error: row.error, costUsd: row.costUsd, simulated: rt.simulated,
    receiptExternalId: row.receiptExternalId, progress, draft, blockers: draft ? approvalBlockers(draft) : [],
    diff: draft?.targetArticle
      ? diffLines(`# ${draft.targetArticle.title}\n\n${draft.targetArticle.body}\n`, `${draft.markdown}\n`).map((p) => ({ added: p.added || undefined, removed: p.removed || undefined, value: p.value }))
      : null,
  };
}

export function listDraftsForGap(gapId: string) {
  const { db } = runtime();
  return db.select({ id: articleDrafts.id, status: articleDrafts.status, mode: articleDrafts.mode, createdAt: articleDrafts.createdAt })
    .from(articleDrafts).where(and(eq(articleDrafts.gapId, gapId), eq(articleDrafts.tenantId, DEV_TENANT_ID))).orderBy(desc(articleDrafts.createdAt)).all();
}

/** Remove or keep a claim. Re-renders the article and re-runs the text checks. Approval is reset. */
export async function updateClaim(id: string, claimId: string, change: { removed?: boolean; acknowledged?: boolean }) {
  const rt = runtime();
  const view = getDraft(id);
  if (!view?.draft || (view.status !== "draft" && view.status !== "approved")) throw new ActionError("not_found", "This draft can't be changed.");
  const d = view.draft;
  const claim = d.blocks.flatMap((b) => b.claims).find((c) => c.id === claimId);
  if (!claim) throw new ActionError("not_found", "Claim not found.");
  if (change.removed !== undefined) claim.removed = change.removed;
  if (change.acknowledged !== undefined) claim.acknowledged = change.acknowledged;
  d.markdown = renderMarkdown(d.title, d.blocks);
  const sources = d.blocks.flatMap((b) => b.claims.flatMap((c) => c.sources));
  d.textFlags = checkArticleText({
    markdown: d.markdown, companies: await companies(), helpCenterPrefix: TENANT_SETTINGS.helpCenterPublicPrefix,
    internalUrls: sources.filter((s) => s.visibility === "internal" && s.url).map((s) => s.url!),
  });
  rt.db.update(articleDrafts).set({ draft: ArticleDraft.parse(d), status: "draft", updatedAt: new Date().toISOString() }).where(eq(articleDrafts.id, id)).run();
}

export function approveDraft(id: string) {
  const view = getDraft(id);
  if (!view?.draft || view.status !== "draft") throw new ActionError("not_found", "Only a draft can be approved.");
  if (view.blockers.length) throw new ActionError("flags_unacknowledged", `Can't approve yet: ${view.blockers.join("; ")}.`);
  runtime().db.update(articleDrafts).set({ status: "approved", updatedAt: new Date().toISOString() }).where(eq(articleDrafts.id, id)).run();
}

export function previewPublish(id: string, userId: string) {
  const rt = runtime();
  const view = getDraft(id);
  if (!view?.draft || view.status !== "approved") throw new ActionError("not_found", "Approve the draft before sending it to the help center.");
  const d = view.draft;
  return createKbDraftPreview(rt.db, {
    tenantId: DEV_TENANT_ID, userId, destinationLabel: `${rt.wiring.readers.knowledgeBase.connector} help center`,
    content: { articleDraftId: id, targetArticleId: d.targetArticle?.id ?? null, title: d.title, body: d.markdown, flags: d.textFlags },
  });
}

export async function commitPublish(i: { previewId: string; userId: string; markGapAddressed: boolean }) {
  const rt = runtime();
  const res = await commitPreview(rt.db, rt.wiring.writers, { tenantId: DEV_TENANT_ID, userId: i.userId, previewId: i.previewId, acknowledgeFlags: false });
  if (res.draftId) {
    const row = rt.db.select({ gapId: articleDrafts.gapId }).from(articleDrafts).where(eq(articleDrafts.id, res.draftId)).get();
    rt.db.update(articleDrafts).set({ status: "published", receiptExternalId: res.receipt.externalId, updatedAt: res.committedAt }).where(eq(articleDrafts.id, res.draftId)).run();
    if (i.markGapAddressed && row?.gapId) setGapStatus(row.gapId, "addressed");
  }
  return res;
}
