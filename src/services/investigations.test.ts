import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createLlm } from "@/ai/llm";
import { createScriptedModel } from "@/ai/scripted/model";
import { scriptLibrary } from "@/ai/scripted/scripts";
import { createWiring } from "@/config/wiring";
import { openDb } from "@/db/client";
import { DbCallLog } from "@/log/db-calllog";
import { createInvestigation, getInvestigation, listInvestigations, recordFirstAction, runStoredInvestigation } from "./investigations";
import { setRuntime } from "./runtime";

beforeAll(() => {
  const db = openDb(":memory:");
  const log = new DbCallLog(db);
  setRuntime({ db, wiring: createWiring(), log, llm: createLlm(createScriptedModel(scriptLibrary), log), simulated: true });
});
afterAll(() => setRuntime(undefined));

describe("investigation service", () => {
  it("creates, runs and stores an investigation with progress and timing", async () => {
    const id = createInvestigation({ ticketId: " afo-1201 ", userId: "u1" });
    expect(getInvestigation(id)?.status).toBe("running");
    await runStoredInvestigation(id);
    const v = getInvestigation(id)!;
    expect(v.status).toBe("completed");
    expect(v.ticketId).toBe("AFO-1201");
    expect(v.result?.outcome).toBe("reply_ready");
    expect(v.progress.map((p) => p.tool)).toContain("search_similar_tickets");
    expect(v.durationMs).not.toBeNull();
    expect(v.simulated).toBe(true);
    expect(listInvestigations()[0]?.id).toBe(id);
  });

  it("records only the first action", async () => {
    const id = createInvestigation({ ticketId: "AFO-1203", userId: "u1" });
    await runStoredInvestigation(id);
    recordFirstAction(id, "copied_draft");
    recordFirstAction(id, "escalated");
    const { db } = await import("./runtime").then((m) => m.runtime());
    const row = db.query.investigations.findFirst({ where: (t, { eq }) => eq(t.id, id) }).sync();
    expect(row?.firstAction).toBe("copied_draft");
  });

  it("fails clearly for an unknown ticket", async () => {
    const id = createInvestigation({ ticketId: "AFO-9999", userId: "u1" });
    await runStoredInvestigation(id);
    expect(getInvestigation(id)).toMatchObject({ status: "failed", error: "Ticket AFO-9999 wasn't found." });
  });
});
