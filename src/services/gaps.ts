/**
 * Documentation gaps and feature requests found through real support activity.
 * Candidates from each investigation are captured here: merged into a matching gap,
 * or opened as a new one. Counts are derived from links (distinct tickets / accounts).
 */
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { DEV_TENANT_ID } from "@/config/app";
import type { GapCandidate, GapStatus, GapType, Severity } from "@/domain";
import { gapLinks, gaps } from "@/db/schema";
import { AUTO_MERGE, SUGGEST, bestMatch, impactScore, maxSeverity, similarity } from "@/knowledge/gap-match";
import { newId } from "@/log/calllog";
import { runtime } from "./runtime";

type GapRow = typeof gaps.$inferSelect;
type LinkOrigin = "investigation" | "history" | "manual";

export interface GapSummary {
  id: string;
  type: GapType;
  title: string;
  productArea: string | null;
  severity: Severity;
  status: GapStatus;
  tickets: number;
  accounts: number;
  score: number;
  lastSeenAt: string;
  newSinceStatusChange: number;
  relatedArticleIds: string[];
}

function activeGaps(): GapRow[] {
  const { db } = runtime();
  return db.select().from(gaps).where(and(eq(gaps.tenantId, DEV_TENANT_ID), isNull(gaps.mergedInto))).all();
}

/** Links a ticket to the best matching gap, or creates a new gap. Returns the gap id. */
export function captureCandidate(c: GapCandidate, link: { ticketId: string; ticketSubject: string; accountId: string | null; investigationId?: string; origin: LinkOrigin }, now = new Date().toISOString()): string {
  const { db } = runtime();
  const match = bestMatch({ type: c.type, title: c.title, relatedArticleIds: c.relatedArticleIds }, activeGaps());
  let gapId: string;
  if (match && match.score >= AUTO_MERGE) {
    const g = match.gap;
    gapId = g.id;
    db.update(gaps).set({
      lastSeenAt: now > g.lastSeenAt ? now : g.lastSeenAt,
      severity: maxSeverity(g.severity, c.severity),
      relatedArticleIds: [...new Set([...g.relatedArticleIds, ...c.relatedArticleIds])],
      productArea: g.productArea ?? c.productArea ?? null,
    }).where(eq(gaps.id, g.id)).run();
  } else {
    gapId = newId("gap");
    db.insert(gaps).values({
      id: gapId, tenantId: DEV_TENANT_ID, type: c.type, title: c.title, notes: c.notes, productArea: c.productArea ?? null,
      severity: c.severity, status: "open", relatedArticleIds: c.relatedArticleIds, createdAt: now, lastSeenAt: now,
    }).run();
  }
  db.insert(gapLinks).values({
    id: newId("gl"), tenantId: DEV_TENANT_ID, gapId, ticketId: link.ticketId, ticketSubject: link.ticketSubject, accountId: link.accountId,
    investigationId: link.investigationId ?? null, origin: link.origin, candidateTitle: c.title, createdAt: now,
  }).run();
  return gapId;
}

export function captureFromInvestigation(i: { investigationId: string; ticketId: string; ticketSubject: string; accountId: string | null; candidates: GapCandidate[] }) {
  return i.candidates.map((c) => captureCandidate(c, { ...i, origin: "investigation" }));
}

function summarize(g: GapRow, links: (typeof gapLinks.$inferSelect)[]): GapSummary {
  const mine = links.filter((l) => l.gapId === g.id);
  const tickets = new Set(mine.map((l) => l.ticketId)).size;
  const accounts = new Set(mine.map((l) => l.accountId).filter(Boolean)).size;
  const since = g.statusChangedAt;
  return {
    id: g.id, type: g.type, title: g.title, productArea: g.productArea, severity: g.severity, status: g.status,
    tickets, accounts, score: impactScore({ tickets, accounts, severity: g.severity }), lastSeenAt: g.lastSeenAt,
    newSinceStatusChange: since ? new Set(mine.filter((l) => l.createdAt > since).map((l) => l.ticketId)).size : 0,
    relatedArticleIds: g.relatedArticleIds,
  };
}

export function listGaps(filter: { kind?: "docs" | "product"; status?: GapStatus | "all" } = {}): GapSummary[] {
  const { db } = runtime();
  const rows = activeGaps().filter((g) =>
    (filter.kind === "product" ? g.type === "product_gap" : filter.kind === "docs" ? g.type !== "product_gap" : true) &&
    (!filter.status || filter.status === "all" || g.status === filter.status));
  if (!rows.length) return [];
  const links = db.select().from(gapLinks).where(inArray(gapLinks.gapId, rows.map((r) => r.id))).all();
  return rows.map((g) => summarize(g, links)).sort((a, b) => b.score - a.score || b.lastSeenAt.localeCompare(a.lastSeenAt));
}

export function getGap(id: string) {
  const { db } = runtime();
  const g = db.select().from(gaps).where(and(eq(gaps.id, id), eq(gaps.tenantId, DEV_TENANT_ID))).get();
  if (!g) return null;
  const links = db.select().from(gapLinks).where(eq(gapLinks.gapId, id)).orderBy(desc(gapLinks.createdAt)).all();
  const others = activeGaps().filter((o) => o.id !== id && o.status === "open");
  const suggestions = others
    .map((o) => ({ gap: o, score: similarity(g, o) }))
    .filter((s) => s.score >= SUGGEST)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map((s) => ({ id: s.gap.id, title: s.gap.title, type: s.gap.type, score: Math.round(s.score * 100) / 100 }));
  return { gap: g, summary: summarize(g, links), links, suggestions, mergedInto: g.mergedInto };
}

export function setGapStatus(id: string, status: GapStatus) {
  const { db } = runtime();
  db.update(gaps).set({ status, statusChangedAt: new Date().toISOString() }).where(and(eq(gaps.id, id), eq(gaps.tenantId, DEV_TENANT_ID))).run();
}

/** Moves every link from `sourceId` into `targetId`; the source stays as a pointer to the target. */
export function mergeGaps(sourceId: string, targetId: string) {
  const { db } = runtime();
  if (sourceId === targetId) return;
  const [src, dst] = [sourceId, targetId].map((id) => db.select().from(gaps).where(and(eq(gaps.id, id), eq(gaps.tenantId, DEV_TENANT_ID))).get());
  if (!src || !dst || src.mergedInto || dst.mergedInto) throw new Error("Both gaps must exist and not already be merged.");
  db.transaction((tx) => {
    tx.update(gapLinks).set({ gapId: targetId }).where(eq(gapLinks.gapId, sourceId)).run();
    tx.update(gaps).set({
      mergedInto: targetId,
    }).where(eq(gaps.id, sourceId)).run();
    tx.update(gaps).set({
      severity: maxSeverity(src.severity, dst.severity),
      relatedArticleIds: [...new Set([...dst.relatedArticleIds, ...src.relatedArticleIds])],
      lastSeenAt: src.lastSeenAt > dst.lastSeenAt ? src.lastSeenAt : dst.lastSeenAt,
      notes: dst.notes.includes(src.notes) ? dst.notes : `${dst.notes}\n\nMerged from "${src.title}": ${src.notes}`.trim(),
    }).where(eq(gaps.id, targetId)).run();
  });
}

/** Titles and links for a gap's related help center articles. */
export async function relatedArticles(ids: string[]) {
  const { wiring } = runtime();
  const out: { id: string; title: string; url: string; visibility: string; updatedAt: string }[] = [];
  for (const id of ids) {
    try {
      const r = await wiring.readers.knowledgeBase.getArticle({ tenantId: DEV_TENANT_ID }, id);
      out.push({ id, title: r.data.title, url: r.data.url, visibility: r.data.visibility, updatedAt: r.data.updatedAt });
    } catch {
      out.push({ id, title: `${id} (not found)`, url: "", visibility: "unknown", updatedAt: "" });
    }
  }
  return out;
}

export async function accountNames(): Promise<Record<string, string>> {
  const companies = await runtime().wiring.crmLookup.listCompanies({ tenantId: DEV_TENANT_ID });
  return Object.fromEntries(companies.map((c) => [c.id, c.name]));
}
