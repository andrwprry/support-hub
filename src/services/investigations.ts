/**
 * Investigation service: the only thing the UI calls. Starts runs, persists results,
 * exposes live progress (from the call log) and records the specialist's first action.
 */
import { and, desc, eq, sum } from "drizzle-orm";
import { DEV_TENANT_ID } from "@/config/app";
import { TENANT_SETTINGS } from "@/config/tenant";
import { InvestigationResult } from "@/domain";
import type { InvestigationResult as Result, Ticket, TicketSummary } from "@/domain";
import { investigations, llmCalls, toolCalls } from "@/db/schema";
import { newId } from "@/log/calllog";
import { runInvestigation } from "@/ai/investigation/run";
import { INVESTIGATION_PROMPT_VERSION } from "@/ai/prompts";
import { activeGuidanceTexts } from "./feedback";
import { captureFromInvestigation } from "./gaps";
import { runtime } from "./runtime";

export type FirstAction = "copied_draft" | "posted_note" | "escalated" | "dismissed";

export interface InvestigationView {
  id: string;
  ticketId: string;
  status: "running" | "completed" | "failed";
  error: string | null;
  startedAt: string;
  completedAt: string | null;
  durationMs: number | null;
  costUsd: number;
  simulated: boolean;
  progress: { tool: string; query: string | null; resultCount: number; status: string; calledAt: string }[];
  result: Result | null;
}

/** The ticket thread for the ticket pane, fetched live (thread content is never stored). */
export async function getTicketThread(ticketId: string): Promise<Ticket | null> {
  try {
    const r = await runtime().wiring.readers.helpDesk.getTicket({ tenantId: DEV_TENANT_ID, ticketId, accountId: null });
    return r.data;
  } catch {
    return null;
  }
}

export async function listOpenTickets(): Promise<TicketSummary[]> {
  return runtime().wiring.helpDeskLookup.listOpenTickets({ tenantId: DEV_TENANT_ID });
}

export function listInvestigations(limit = 20) {
  const { db } = runtime();
  return db
    .select({ id: investigations.id, ticketId: investigations.ticketId, status: investigations.status, outcome: investigations.outcome, confidence: investigations.confidence, startedAt: investigations.startedAt })
    .from(investigations)
    .where(eq(investigations.tenantId, DEV_TENANT_ID))
    .orderBy(desc(investigations.startedAt))
    .limit(limit)
    .all();
}

/** Creates the record and returns its id immediately; `run` performs the investigation. */
export function createInvestigation(input: { ticketId: string; extraContext?: string; userId: string }) {
  const { db } = runtime();
  const id = newId("inv");
  db.insert(investigations).values({
    id, tenantId: DEV_TENANT_ID, ticketId: input.ticketId.trim().toUpperCase(), status: "running",
    extraContext: input.extraContext?.trim() || null, promptVersion: INVESTIGATION_PROMPT_VERSION,
    startedAt: new Date().toISOString(), createdBy: input.userId,
  }).run();
  return id;
}

export async function runStoredInvestigation(id: string): Promise<void> {
  const rt = runtime();
  const row = rt.db.select().from(investigations).where(eq(investigations.id, id)).get();
  if (!row) return;
  const finish = (values: Partial<typeof investigations.$inferInsert>) => {
    const totals = rt.db
      .select({ input: sum(llmCalls.inputTokens), output: sum(llmCalls.outputTokens), cost: sum(llmCalls.costUsd) })
      .from(llmCalls).where(eq(llmCalls.investigationId, id)).get();
    rt.db.update(investigations).set({
      ...values, completedAt: new Date().toISOString(),
      inputTokens: Number(totals?.input ?? 0), outputTokens: Number(totals?.output ?? 0), costUsd: Number(totals?.cost ?? 0),
    }).where(eq(investigations.id, id)).run();
  };
  try {
    const outcome = await runInvestigation(
      { tenantId: row.tenantId, investigationId: id, ticketId: row.ticketId, extraContext: row.extraContext ?? undefined, guidance: activeGuidanceTexts() },
      { llm: rt.llm, readers: rt.wiring.readers, crmLookup: rt.wiring.crmLookup, log: rt.log, tenant: TENANT_SETTINGS, simulated: rt.simulated },
    );
    if (outcome.status === "completed") {
      finish({ status: "completed", accountId: outcome.accountId, result: outcome.result, outcome: outcome.result.outcome, confidence: outcome.result.confidence });
      captureFromInvestigation({
        investigationId: id, ticketId: row.ticketId, ticketSubject: outcome.result.context.ticket.subject,
        accountId: outcome.accountId, candidates: outcome.result.gapCandidates,
      });
    }
    else finish({ status: "failed", accountId: outcome.accountId, result: { error: outcome.reason } });
  } catch (e) {
    const reason = e instanceof Error && e.name === "NotFoundError" ? `Ticket ${row.ticketId} wasn't found.` : "The investigation failed unexpectedly.";
    if (!(e instanceof Error && e.name === "NotFoundError")) console.error("investigation failed", id, e instanceof Error ? e.name : "unknown");
    finish({ status: "failed", result: { error: reason } });
  }
}

export function getInvestigation(id: string): InvestigationView | null {
  const rt = runtime();
  const row = rt.db.select().from(investigations).where(and(eq(investigations.id, id), eq(investigations.tenantId, DEV_TENANT_ID))).get();
  if (!row) return null;
  const progress = rt.db
    .select({ tool: toolCalls.tool, query: toolCalls.query, resultCount: toolCalls.resultCount, status: toolCalls.status, calledAt: toolCalls.calledAt })
    .from(toolCalls).where(eq(toolCalls.investigationId, id)).orderBy(toolCalls.calledAt).all();
  const parsed = row.status === "completed" ? InvestigationResult.safeParse(row.result) : null;
  const error = row.status === "failed" ? String((row.result as { error?: string } | null)?.error ?? "Failed.") : null;
  return {
    id: row.id, ticketId: row.ticketId, status: row.status, error, startedAt: row.startedAt, completedAt: row.completedAt,
    durationMs: row.completedAt ? new Date(row.completedAt).getTime() - new Date(row.startedAt).getTime() : null,
    costUsd: row.costUsd, simulated: rt.simulated, progress, result: parsed?.success ? parsed.data : null,
  };
}

/** Timing capture for ROI (strategy §7): only the first action is recorded. */
export function recordFirstAction(id: string, action: FirstAction) {
  const { db } = runtime();
  const row = db.select({ firstActionAt: investigations.firstActionAt }).from(investigations).where(eq(investigations.id, id)).get();
  if (!row || row.firstActionAt) return;
  db.update(investigations).set({ firstAction: action, firstActionAt: new Date().toISOString() }).where(eq(investigations.id, id)).run();
}

export function isSimulated() {
  return runtime().simulated;
}
