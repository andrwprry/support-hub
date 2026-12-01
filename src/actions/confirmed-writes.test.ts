import { describe, expect, it } from "vitest";
import { MockHelpDesk } from "@/connectors/mock";
import { openDb } from "@/db/client";
import { actionLog, actionPreviews } from "@/db/schema";
import type { DraftFlag } from "@/domain";
import { acmeDataset } from "@/seed/acme";
import { commitNotePreview, createNotePreview } from "./confirmed-writes";

const T = "tenant_dev";
const block: DraftFlag = { kind: "commercial_term", severity: "block", message: "credit" };

function setup(flags: DraftFlag[] = []) {
  const db = openDb(":memory:");
  const writer = new MockHelpDesk(acmeDataset);
  const now = new Date("2026-12-01T10:00:00Z");
  const p = createNotePreview(db, { tenantId: T, userId: "u1", investigationId: "inv_1", ticketId: "AFO-1203", body: "Please reconnect LedgerLine.", flags, destinationLabel: "mock help desk", now });
  return { db, writer, p, now };
}

describe("confirmed writes", () => {
  it("writes exactly the previewed content and logs it", async () => {
    const { db, writer, p, now } = setup();
    const r = await commitNotePreview(db, writer, { tenantId: T, userId: "u1", previewId: p.id, acknowledgeFlags: false, now });
    expect(writer.notes).toEqual([expect.objectContaining({ ticketId: "AFO-1203", body: "Please reconnect LedgerLine." })]);
    expect(r.destination).toBe("Private note on ticket AFO-1203 (mock help desk)");
    expect(db.select().from(actionLog).all()).toEqual([expect.objectContaining({ status: "committed", previewId: p.id })]);
  });

  it("can't be committed twice", async () => {
    const { db, writer, p, now } = setup();
    await commitNotePreview(db, writer, { tenantId: T, userId: "u1", previewId: p.id, acknowledgeFlags: false, now });
    await expect(commitNotePreview(db, writer, { tenantId: T, userId: "u1", previewId: p.id, acknowledgeFlags: false, now })).rejects.toMatchObject({ code: "already_used" });
    expect(writer.notes).toHaveLength(1);
  });

  it("refuses another user, another tenant and expired previews", async () => {
    const { db, writer, p, now } = setup();
    await expect(commitNotePreview(db, writer, { tenantId: T, userId: "u2", previewId: p.id, acknowledgeFlags: false, now })).rejects.toMatchObject({ code: "wrong_user" });
    await expect(commitNotePreview(db, writer, { tenantId: "other", userId: "u1", previewId: p.id, acknowledgeFlags: false, now })).rejects.toMatchObject({ code: "not_found" });
    const later = new Date(now.getTime() + 11 * 60 * 1000);
    await expect(commitNotePreview(db, writer, { tenantId: T, userId: "u1", previewId: p.id, acknowledgeFlags: false, now: later })).rejects.toMatchObject({ code: "expired" });
    expect(writer.notes).toHaveLength(0);
  });

  it("requires explicit acknowledgement of blocking flags", async () => {
    const { db, writer, p, now } = setup([block]);
    await expect(commitNotePreview(db, writer, { tenantId: T, userId: "u1", previewId: p.id, acknowledgeFlags: false, now })).rejects.toMatchObject({ code: "flags_unacknowledged" });
    const r = await commitNotePreview(db, writer, { tenantId: T, userId: "u1", previewId: p.id, acknowledgeFlags: true, now });
    expect(r.acknowledgedFlags).toBe(true);
  });

  it("rejects a preview whose stored content was tampered with", async () => {
    const { db, writer, p, now } = setup();
    db.update(actionPreviews).set({ content: { ticketId: "AFO-1203", body: "Something else", flags: [] } }).run();
    await expect(commitNotePreview(db, writer, { tenantId: T, userId: "u1", previewId: p.id, acknowledgeFlags: false, now })).rejects.toMatchObject({ code: "not_found" });
    expect(writer.notes).toHaveLength(0);
  });

  it("logs a failed write and reports it", async () => {
    const { db, p, now } = setup();
    const failing = { addPrivateNote: async () => { throw new Error("down"); } };
    await expect(commitNotePreview(db, failing, { tenantId: T, userId: "u1", previewId: p.id, acknowledgeFlags: false, now })).rejects.toMatchObject({ code: "write_failed" });
    expect(db.select().from(actionLog).all()[0]?.status).toBe("failed");
  });
});
