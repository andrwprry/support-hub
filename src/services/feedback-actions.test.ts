import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createLlm } from "@/ai/llm";
import { createScriptedModel } from "@/ai/scripted/model";
import { scriptLibrary } from "@/ai/scripted/scripts";
import { createWiring, type Wiring } from "@/config/wiring";
import { openDb } from "@/db/client";
import { investigations } from "@/db/schema";
import { DbCallLog } from "@/log/db-calllog";
import { eq } from "drizzle-orm";
import { commitPrivateNote, previewPrivateNote } from "./actions";
import { activeGuidanceTexts, listGuidance, saveRating, setGuidanceActive } from "./feedback";
import { createInvestigation, runStoredInvestigation } from "./investigations";
import { runtime, setRuntime } from "./runtime";

let wiring: Wiring;
beforeAll(() => {
  const db = openDb(":memory:");
  const log = new DbCallLog(db);
  wiring = createWiring();
  setRuntime({ db, wiring, log, llm: createLlm(createScriptedModel(scriptLibrary), log), simulated: true });
});
afterAll(() => setRuntime(undefined));

async function investigate(ticketId: string) {
  const id = createInvestigation({ ticketId, userId: "u1" });
  await runStoredInvestigation(id);
  return id;
}

describe("feedback", () => {
  it("turns corrections into removable guidance", async () => {
    const id = await investigate("AFO-1201");
    saveRating({ investigationId: id, userId: "u1", helpful: true });
    saveRating({ investigationId: id, userId: "u1", findingId: "F8", correction: "Mention that 2FA enforcement can still matter if users mix SSO and passwords." });
    expect(activeGuidanceTexts()).toEqual([expect.stringContaining("(from AFO-1201, F8)")]);
    setGuidanceActive(listGuidance()[0]!.id, false);
    expect(activeGuidanceTexts()).toEqual([]);
  });

  it("ignores ratings for unknown investigations", () => {
    expect(saveRating({ investigationId: "inv_nope", userId: "u1", helpful: false, comment: "x" })).toBeNull();
  });
});

describe("posting a private note", () => {
  it("re-checks the edited text on the server and posts after confirmation", async () => {
    const id = await investigate("AFO-1203");
    const p = await previewPrivateNote({ investigationId: id, userId: "u1", body: "Hi Kevin, please reconnect LedgerLine under Settings > Integrations." });
    expect(p.content.flags.filter((f) => f.severity === "block")).toEqual([]);
    expect(p.destination).toMatch(/AFO-1203/);
    await commitPrivateNote({ previewId: p.id, userId: "u1", acknowledgeFlags: false });
    expect((wiring.writers.helpDesk as unknown as { notes: unknown[] }).notes).toHaveLength(1);
    expect(runtime().db.select().from(investigations).where(eq(investigations.id, id)).get()?.firstAction).toBe("posted_note");
  });

  it("flags a credit added while editing, and blocks without acknowledgement", async () => {
    const id = await investigate("AFO-1203");
    const p = await previewPrivateNote({ investigationId: id, userId: "u1", body: "We'll credit you one month ($1,200)." });
    expect(p.content.flags.map((f) => f.kind)).toEqual(expect.arrayContaining(["commercial_term", "pricing_or_deal"]));
    await expect(commitPrivateNote({ previewId: p.id, userId: "u1", acknowledgeFlags: false })).rejects.toMatchObject({ code: "flags_unacknowledged" });
  });
});
