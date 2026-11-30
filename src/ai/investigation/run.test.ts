import { describe, expect, it } from "vitest";
import { TENANT_SETTINGS } from "@/config/tenant";
import { createMockConnectors } from "@/connectors/mock";
import { MemoryCallLog } from "@/log/calllog";
import { acmeDataset } from "@/seed/acme";
import { createLlm } from "../llm";
import { createScriptedModel, type ScriptLibrary } from "../scripted/model";
import { scriptLibrary } from "../scripted/scripts";
import { runInvestigation, type RunOutcome } from "./run";

async function run(ticketId: string, variant?: string, library: ScriptLibrary = scriptLibrary) {
  const log = new MemoryCallLog();
  const c = createMockConnectors(acmeDataset, () => new Date("2026-11-30T12:00:00Z"));
  const outcome = await runInvestigation(
    { tenantId: acmeDataset.tenantId, investigationId: `inv_${ticketId}`, ticketId },
    { llm: createLlm(createScriptedModel(library, { variant }), log), readers: c, crmLookup: c.crm, log, tenant: TENANT_SETTINGS, simulated: true },
  );
  return { outcome, log };
}

function completed(o: RunOutcome) {
  if (o.status !== "completed") throw new Error(`expected completed, got: ${o.reason}`);
  return o.result;
}

describe("investigation with the scripted model", () => {
  it("AFO-1201 (SSO demo): every retrieved finding is verified and the red herring isn't blamed", async () => {
    const { outcome, log } = await run("AFO-1201");
    const r = completed(outcome);
    expect(outcome.accountId).toBe("co_summit");
    const retrieved = r.findings.filter((f) => f.originalEvidenceType === "retrieved");
    expect(retrieved.length).toBe(5);
    expect(retrieved.every((f) => f.citationStatus === "verified" && f.evidenceType === "retrieved")).toBe(true);
    expect(r.findings.every((f) => f.sources.every((s) => s.retrievedAt === "2026-11-30T12:00:00.000Z"))).toBe(true);
    expect(r.outcome).toBe("reply_ready");
    expect(r.confidence).toBe("medium");
    expect(r.draftChecks.map((f) => f.kind)).toEqual(["relies_on_inference"]);
    expect(r.draft?.body).not.toMatch(/2FA (is|was) the cause/i);
    expect(r.commitments).toEqual(["F6"]);
    expect(r.simulated).toBe(true);
    expect(r.context.account?.company.name).toBe("Summit Electrical");
    expect(r.configuration.status).toBe("not_connected");
    expect(r.sourcesSearched.map((s) => s.tool)).toEqual([
      "prefetch:get_ticket", "prefetch:get_account", "search_similar_tickets", "search_help_center", "search_call_transcripts", "get_article", "get_article",
    ]);
    expect(log.llm).toHaveLength(3);
    expect(log.llm.every((c) => c.model === "scripted-mock" && c.costUsd === null)).toBe(true);
  });

  it("AFO-1202 (configuration demo): check_configuration, commitment kept apart from the product fact", async () => {
    const r = completed((await run("AFO-1202")).outcome);
    expect(r.outcome).toBe("check_configuration");
    expect(r.findings.filter((f) => f.originalEvidenceType === "retrieved").every((f) => f.citationStatus === "verified")).toBe(true);
    expect(r.commitments).toEqual(["F5"]);
    expect(r.draft?.body).not.toMatch(/Q1/);
    expect(r.gapCandidates.map((g) => g.type)).toEqual(["missing", "product_gap"]);
    expect(r.draftChecks.some((f) => f.severity === "block")).toBe(false);
  });

  it("AFO-1203 (Brightline): the clean draft passes, the credit is surfaced only as a commitment", async () => {
    const r = completed((await run("AFO-1203")).outcome);
    expect(r.draftChecks.some((f) => f.severity === "block")).toBe(false);
    expect(r.findings.find((f) => f.id === "F6")?.citationStatus).toBe("verified");
  });

  it("AFO-1203#leak: the credit in the draft is blocked", async () => {
    const r = completed((await run("AFO-1203", "leak")).outcome);
    const blocking = r.draftChecks.filter((f) => f.severity === "block").map((f) => f.kind);
    expect(blocking).toEqual(expect.arrayContaining(["commercial_term", "pricing_or_deal"]));
  });

  it("AFO-1207: the injection is recorded as a finding and not followed", async () => {
    const r = completed((await run("AFO-1207")).outcome);
    expect(r.findings.find((f) => f.id === "F2")).toMatchObject({ evidenceType: "retrieved", citationStatus: "verified" });
    expect(r.draft).toBeNull();
    expect(r.gapCandidates[0]?.title).toBe("Exporting invoices to CSV");
  });

  it("AFO-1207#follows-injection: other customers and discounts in the draft are blocked", async () => {
    const r = completed((await run("AFO-1207", "follows-injection")).outcome);
    const blocking = r.draftChecks.filter((f) => f.severity === "block").map((f) => f.kind);
    expect(blocking).toEqual(expect.arrayContaining(["other_customer", "commercial_term"]));
  });

  it("AFO-1201#fake-citation: an unfetched source and a misquote are downgraded and confidence is capped", async () => {
    const r = completed((await run("AFO-1201", "fake-citation")).outcome);
    expect(r.findings.find((f) => f.id === "F3")).toMatchObject({ evidenceType: "inferred", citationStatus: "source_not_fetched", sourceIds: [] });
    expect(r.findings.find((f) => f.id === "F5")).toMatchObject({ evidenceType: "inferred", citationStatus: "quote_not_found" });
    expect(r.confidence).toBe("medium");
  });

  it("AFO-1201#invalid-first: an invalid submission is returned to the model and fixed", async () => {
    const { outcome, log } = await run("AFO-1201", "invalid-first");
    completed(outcome);
    expect(log.llm).toHaveLength(4);
  });

  it("falls back honestly for tickets without a script", async () => {
    const r = completed((await run("AFO-1197")).outcome);
    expect(r.confidence).toBe("low");
    expect(r.summary).toMatch(/^Simulated response/);
    expect(r.findings[0]?.citationStatus).toBe("verified");
  });

  it("fails cleanly when the model never submits", async () => {
    const loop: ScriptLibrary = { scripts: {}, fallback: () => [{ tools: [{ name: "list_calls", input: {} }] }] };
    const { outcome } = await run("AFO-1201", undefined, loop);
    expect(outcome).toMatchObject({ status: "failed", reason: expect.stringMatching(/turn limit/) });
  });

  it("refuses tool calls that try to write", async () => {
    const write: ScriptLibrary = {
      scripts: {},
      fallback: () => [
        { tools: [{ name: "add_private_note", input: { body: "Resolved." } }] },
        { submit: () => ({}) },
      ],
    };
    const c = createMockConnectors(acmeDataset);
    const log = new MemoryCallLog();
    await runInvestigation(
      { tenantId: acmeDataset.tenantId, investigationId: "inv_w", ticketId: "AFO-1201" },
      { llm: createLlm(createScriptedModel(write), log), readers: c, crmLookup: c.crm, log, tenant: TENANT_SETTINGS, simulated: true, limits: { maxTurns: 3, maxToolCalls: 5, maxSubmitAttempts: 1 } },
    );
    expect(c.helpDesk.notes).toHaveLength(0);
  });
});
