/**
 * Confirmed writes (Stage 2 §6.2). The ONLY module that calls Writers.
 *  preview: stores the exact content, destination and re-run checks server-side; returns an id
 *  commit:  takes only that id; writes the stored content, never anything from the request
 * Refuses expired, reused or other users' previews, and blocking flags that weren't acknowledged.
 */
import crypto from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "@/db/client";
import { actionLog, actionPreviews } from "@/db/schema";
import type { DraftFlag } from "@/domain";
import type { HelpDeskWriter } from "@/connectors/helpdesk/types";
import type { KnowledgeBaseWriter } from "@/connectors/kb/types";
import type { WriteReceipt } from "@/connectors/shared/writes";
import { hasBlockingFlags } from "@/guardrails/draft";
import { newId } from "@/log/calllog";

export const PREVIEW_TTL_MS = 10 * 60 * 1000;

export type ActionErrorCode = "not_found" | "expired" | "already_used" | "wrong_user" | "flags_unacknowledged" | "write_failed";

export class ActionError extends Error {
  constructor(readonly code: ActionErrorCode, message: string) {
    super(message);
    this.name = "ActionError";
  }
}

export interface NotePreviewContent {
  ticketId: string;
  body: string;
  flags: DraftFlag[];
}

export interface KbDraftPreviewContent {
  articleDraftId: string;
  /** Set for an edit of an existing article. */
  targetArticleId: string | null;
  title: string;
  body: string;
  flags: DraftFlag[];
}

type Kind = "post_private_note" | "create_kb_draft" | "update_kb_draft";

export interface Preview<C = NotePreviewContent> {
  id: string;
  kind: Kind;
  destination: string;
  content: C;
  expiresAt: string;
}

export interface Writers {
  helpDesk: HelpDeskWriter;
  knowledgeBase: KnowledgeBaseWriter;
}

const hash = (v: unknown) => crypto.createHash("sha256").update(JSON.stringify(v)).digest("hex");

function insertPreview<C>(db: Db, i: { tenantId: string; userId: string; kind: Kind; destination: string; content: C; investigationId?: string; draftId?: string; now?: Date }): Preview<C> {
  const now = i.now ?? new Date();
  const row = {
    id: newId("pv"), tenantId: i.tenantId, userId: i.userId, kind: i.kind, destination: i.destination, content: i.content,
    contentHash: hash({ destination: i.destination, content: i.content }), investigationId: i.investigationId ?? null, draftId: i.draftId ?? null,
    createdAt: now.toISOString(), expiresAt: new Date(now.getTime() + PREVIEW_TTL_MS).toISOString(),
  };
  db.insert(actionPreviews).values(row).run();
  return { id: row.id, kind: i.kind, destination: i.destination, content: i.content, expiresAt: row.expiresAt };
}

export function createKbDraftPreview(db: Db, i: {
  tenantId: string; userId: string; content: KbDraftPreviewContent; destinationLabel: string; now?: Date;
}): Preview<KbDraftPreviewContent> {
  const destination = i.content.targetArticleId
    ? `Draft update to "${i.content.title}" in the ${i.destinationLabel} (not published)`
    : `New draft article "${i.content.title}" in the ${i.destinationLabel} (not published)`;
  return insertPreview(db, { ...i, kind: i.content.targetArticleId ? "update_kb_draft" : "create_kb_draft", destination, draftId: i.content.articleDraftId });
}

export function createNotePreview(db: Db, i: {
  tenantId: string; userId: string; investigationId: string; ticketId: string; body: string; flags: DraftFlag[]; destinationLabel: string; now?: Date;
}): Preview {
  const content: NotePreviewContent = { ticketId: i.ticketId, body: i.body, flags: i.flags };
  return insertPreview(db, { ...i, kind: "post_private_note", destination: `Private note on ticket ${i.ticketId} (${i.destinationLabel})`, content });
}

/** Commits any preview kind. Writes only the content stored with the preview. */
export async function commitPreview(db: Db, writers: Writers, i: {
  tenantId: string; userId: string; previewId: string; acknowledgeFlags: boolean; now?: Date;
}) {
  const now = i.now ?? new Date();
  const p = db.select().from(actionPreviews).where(and(eq(actionPreviews.id, i.previewId), eq(actionPreviews.tenantId, i.tenantId))).get();
  if (!p) throw new ActionError("not_found", "This preview doesn't exist.");
  if (p.userId !== i.userId) throw new ActionError("wrong_user", "Only the person who created the preview can confirm it.");
  if (p.usedAt) throw new ActionError("already_used", "This preview was already used.");
  if (now.toISOString() > p.expiresAt) throw new ActionError("expired", "This preview expired. Create a new one.");
  const content = p.content as NotePreviewContent | KbDraftPreviewContent;
  if (hash({ destination: p.destination, content }) !== p.contentHash) throw new ActionError("not_found", "This preview is invalid.");
  if (hasBlockingFlags(content.flags) && !i.acknowledgeFlags)
    throw new ActionError("flags_unacknowledged", "Resolve or acknowledge the flagged issues first.");

  // Claim the preview before writing so a double click can't write twice.
  const claimed = db.update(actionPreviews).set({ usedAt: now.toISOString() })
    .where(and(eq(actionPreviews.id, p.id), eq(actionPreviews.tenantId, i.tenantId), isNull(actionPreviews.usedAt))).run();
  if (claimed.changes !== 1) throw new ActionError("already_used", "This preview was already used.");

  const base = { id: newId("act"), tenantId: i.tenantId, userId: i.userId, previewId: p.id, kind: p.kind, destination: p.destination, contentHash: p.contentHash, committedAt: now.toISOString() };
  try {
    let receipt: WriteReceipt;
    if (p.kind === "post_private_note") {
      const c = content as NotePreviewContent;
      receipt = await writers.helpDesk.addPrivateNote(c.ticketId, c.body);
    } else {
      const c = content as KbDraftPreviewContent;
      receipt = p.kind === "update_kb_draft" && c.targetArticleId
        ? await writers.knowledgeBase.updateDraft(c.targetArticleId, { title: c.title, body: c.body })
        : await writers.knowledgeBase.createDraft({ title: c.title, body: c.body });
    }
    db.insert(actionLog).values({ ...base, status: "committed", receiptExternalId: receipt.externalId }).run();
    return { receipt, kind: p.kind, destination: p.destination, committedAt: base.committedAt, acknowledgedFlags: hasBlockingFlags(content.flags), investigationId: p.investigationId, draftId: p.draftId };
  } catch {
    db.insert(actionLog).values({ ...base, status: "failed", receiptExternalId: null }).run();
    throw new ActionError("write_failed", "The write failed. Nothing was written.");
  }
}

/** Private notes only (kept for callers that only have a help desk writer). */
export function commitNotePreview(db: Db, writer: HelpDeskWriter, i: Parameters<typeof commitPreview>[2]) {
  const p = db.select({ kind: actionPreviews.kind }).from(actionPreviews).where(eq(actionPreviews.id, i.previewId)).get();
  if (p && p.kind !== "post_private_note") throw new ActionError("not_found", "This preview doesn't exist.");
  const noKb: KnowledgeBaseWriter = {
    createDraft: async () => { throw new Error("not available"); },
    updateDraft: async () => { throw new Error("not available"); },
  };
  return commitPreview(db, { helpDesk: writer, knowledgeBase: noKb }, i);
}
