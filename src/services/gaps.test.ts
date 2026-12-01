import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createLlm } from "@/ai/llm";
import { createScriptedModel } from "@/ai/scripted/model";
import { scriptLibrary } from "@/ai/scripted/scripts";
import { createWiring } from "@/config/wiring";
import { openDb } from "@/db/client";
import { DbCallLog } from "@/log/db-calllog";
import { seedDemoHistory } from "./demo";
import { getGap, listGaps, mergeGaps, setGapStatus } from "./gaps";
import { createInvestigation, runStoredInvestigation } from "./investigations";
import { setRuntime } from "./runtime";

beforeAll(() => {
  const db = openDb(":memory:");
  const log = new DbCallLog(db);
  setRuntime({ db, wiring: createWiring(), log, llm: createLlm(createScriptedModel(scriptLibrary), log), simulated: true });
});
afterAll(() => setRuntime(undefined));

const byTitle = (re: RegExp) => listGaps({ status: "all" }).find((g) => re.test(g.title));

describe("gaps", () => {
  it("loads demo history once and ranks by impact (LedgerLine: 4 customers, then G1: 5 tickets, 3 customers)", () => {
    expect(seedDemoHistory().created).toBe(true);
    expect(seedDemoHistory().created).toBe(false);
    const docs = listGaps({ kind: "docs" });
    expect(docs).toHaveLength(5);
    expect(docs[0]).toMatchObject({ tickets: 4, accounts: 4, severity: "high" });
    expect(docs[0]!.title).toMatch(/LedgerLine/);
    expect(docs[1]).toMatchObject({ tickets: 5, accounts: 3, severity: "high" });
    expect(docs[1]!.title).toMatch(/custom field is deleted/);
    expect(listGaps({ kind: "product" }).map((g) => g.title)).toEqual(expect.arrayContaining(["Bulk edit recurring jobs"]));
  });

  it("merges an investigation's candidates into the existing gaps instead of duplicating them", async () => {
    const before = listGaps({ status: "all" }).length;
    const id = createInvestigation({ ticketId: "AFO-1202", userId: "u1" });
    await runStoredInvestigation(id);
    expect(listGaps({ status: "all" })).toHaveLength(before);
    const g1 = getGap(byTitle(/custom field is deleted/)!.id)!;
    expect(g1.links.some((l) => l.origin === "investigation" && l.investigationId === id)).toBe(true);
    expect(g1.summary.tickets).toBe(5); // AFO-1202 was already linked: distinct tickets, not double counted
  });

  it("opens a new gap for something not seen before", async () => {
    const id = createInvestigation({ ticketId: "AFO-1207", userId: "u1" });
    await runStoredInvestigation(id);
    expect(byTitle(/Exporting invoices to CSV/)).toMatchObject({ tickets: 1, accounts: 1, status: "open" });
  });

  it("counts new tickets after a gap was marked addressed", async () => {
    const g2 = byTitle(/LedgerLine/)!;
    setGapStatus(g2.id, "addressed");
    await new Promise((r) => setTimeout(r, 5));
    const id = createInvestigation({ ticketId: "AFO-1203", userId: "u1" });
    await runStoredInvestigation(id);
    expect(byTitle(/LedgerLine/)).toMatchObject({ status: "addressed", newSinceStatusChange: 1 });
  });

  it("merges two gaps manually and keeps the source as a pointer", () => {
    const csv = byTitle(/Exporting invoices/)!;
    const g4 = byTitle(/Auto-assign/)!;
    mergeGaps(csv.id, g4.id);
    expect(listGaps({ status: "all" }).some((g) => g.id === csv.id)).toBe(false);
    expect(getGap(csv.id)?.mergedInto).toBe(g4.id);
    expect(getGap(g4.id)?.summary.tickets).toBe(3);
  });
});
