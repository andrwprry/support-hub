/** Service wrapper for confirmed writes: re-runs draft checks on the edited text, then hands off to src/actions. */
import { desc, eq } from "drizzle-orm";
import { DEV_TENANT_ID } from "@/config/app";
import { TENANT_SETTINGS } from "@/config/tenant";
import { ActionError, commitNotePreview, createNotePreview } from "@/actions/confirmed-writes";
import { actionLog, actionPreviews } from "@/db/schema";
import { checkDraft } from "@/guardrails/draft";
import { getInvestigation, recordFirstAction } from "./investigations";
import { runtime } from "./runtime";

export { ActionError };

export async function previewPrivateNote(i: { investigationId: string; body: string; userId: string }) {
  const rt = runtime();
  const view = getInvestigation(i.investigationId);
  const r = view?.result;
  if (!view || !r) throw new ActionError("not_found", "Investigation not found or not finished.");
  const body = i.body.trim();
  if (!body) throw new ActionError("not_found", "The note is empty.");

  // Requester email and other customers come from connectors, not from the stored result or the client.
  const tenant = { tenantId: DEV_TENANT_ID };
  const ticket = await rt.wiring.readers.helpDesk.getTicket({ ...tenant, ticketId: view.ticketId, accountId: null });
  const companies = await rt.wiring.crmLookup.listCompanies(tenant);
  const sources = r.findings.flatMap((f) => f.sources);
  const flags = checkDraft({
    body, reliesOn: r.draft?.reliesOn ?? [], findings: r.findings, account: r.context.account,
    otherAccounts: companies.filter((c) => c.id !== r.context.account?.company.id).map((c) => ({ name: c.name, domain: c.domain })),
    requesterEmail: ticket.data.requester.email, ticketId: view.ticketId,
    allowedLinkPrefixes: [TENANT_SETTINGS.helpCenterPublicPrefix, ...sources.filter((s) => s.visibility === "shareable" && s.url).map((s) => s.url!)],
    internalUrls: sources.filter((s) => s.visibility === "internal" && s.url).map((s) => s.url!),
  });
  return createNotePreview(rt.db, {
    tenantId: DEV_TENANT_ID, userId: i.userId, investigationId: i.investigationId, ticketId: view.ticketId, body, flags,
    destinationLabel: `${rt.wiring.readers.helpDesk.connector} help desk`,
  });
}

export async function commitPrivateNote(i: { previewId: string; acknowledgeFlags: boolean; userId: string }) {
  const rt = runtime();
  const res = await commitNotePreview(rt.db, rt.wiring.writers.helpDesk, { tenantId: DEV_TENANT_ID, userId: i.userId, previewId: i.previewId, acknowledgeFlags: i.acknowledgeFlags });
  const preview = rt.db.select({ investigationId: actionPreviews.investigationId }).from(actionPreviews).where(eq(actionPreviews.id, i.previewId)).get();
  if (preview?.investigationId) recordFirstAction(preview.investigationId, "posted_note");
  return res;
}

export function recentActions(limit = 20) {
  const { db } = runtime();
  return db.select().from(actionLog).where(eq(actionLog.tenantId, DEV_TENANT_ID)).orderBy(desc(actionLog.committedAt)).limit(limit).all();
}

