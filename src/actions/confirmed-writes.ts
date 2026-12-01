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

export interface Preview {
  id: string;
  kind: "post_private_note";
  destination: string;
  content: NotePreviewContent;
  expiresAt: string;
}

const hash = (v: unknown) => crypto.createHash("sha256").update(JSON.stringify(v)).digest("hex");

export function createNotePreview(db: Db, i: {
  tenantId: string; userId: string; investigationId: string; ticketId: string; body: string; flags: DraftFlag[]; destinationLabel: string; now?: Date;
}): Preview {
  const now = i.now ?? new Date();
  const content: NotePreviewContent = { ticketId: i.ticketId, body: i.body, flags: i.flags };
  const destination = `Private note on ticket ${i.ticketId} (${i.destinationLabel})`;
  const row = {
    id: newId("pv"), tenantId: i.tenantId, userId: i.userId, kind: "post_private_note" as const, destination, content,
    contentHash: hash({ destination, content }), investigationId: i.investigationId, createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + PREVIEW_TTL_MS).toISOString(),
  };
  db.insert(actionPreviews).values(row).run();
  return { id: row.id, kind: row.kind, destination, content, expiresAt: row.expiresAt };
}

export async function commitNotePreview(db: Db, writer: HelpDeskWriter, i: {
  tenantId: string; userId: string; previewId: string; acknowledgeFlags: boolean; now?: Date;
}) {
  const now = i.now ?? new Date();
  const p = db.select().from(actionPreviews).where(and(eq(actionPreviews.id, i.previewId), eq(actionPreviews.tenantId, i.tenantId))).get();
  if (!p || p.kind !== "post_private_note") throw new ActionError("not_found", "This preview doesn't exist.");
  if (p.userId !== i.userId) throw new ActionError("wrong_user", "Only the person who created the preview can confirm it.");
  if (p.usedAt) throw new ActionError("already_used", "This preview was already posted.");
  if (now.toISOString() > p.expiresAt) throw new ActionError("expired", "This preview expired. Create a new one.");
  const content = p.content as NotePreviewContent;
  if (hash({ destination: p.destination, content }) !== p.contentHash) throw new ActionError("not_found", "This preview is invalid.");
  if (hasBlockingFlags(content.flags) && !i.acknowledgeFlags)
    throw new ActionError("flags_unacknowledged", "Resolve or acknowledge the flagged issues before posting.");

  // Claim the preview before writing so a double click can't post twice.
  const claimed = db.update(actionPreviews).set({ usedAt: now.toISOString() })
    .where(and(eq(actionPreviews.id, p.id), eq(actionPreviews.tenantId, i.tenantId), isNull(actionPreviews.usedAt))).run();
  if (claimed.changes !== 1) throw new ActionError("already_used", "This preview was already posted.");

  const base = { id: newId("act"), tenantId: i.tenantId, userId: i.userId, previewId: p.id, kind: p.kind, destination: p.destination, contentHash: p.contentHash, committedAt: now.toISOString() };
  try {
    const receipt = await writer.addPrivateNote(content.ticketId, content.body);
    db.insert(actionLog).values({ ...base, status: "committed", receiptExternalId: receipt.externalId }).run();
    return { receipt, destination: p.destination, committedAt: base.committedAt, acknowledgedFlags: hasBlockingFlags(content.flags) };
  } catch {
    db.insert(actionLog).values({ ...base, status: "failed", receiptExternalId: null }).run();
    throw new ActionError("write_failed", "Posting failed. Nothing was written.");
  }
}
