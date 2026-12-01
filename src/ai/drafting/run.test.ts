import { describe, expect, it } from "vitest";
import { TENANT_SETTINGS } from "@/config/tenant";
import { createMockConnectors } from "@/connectors/mock";
import { approvalBlockers } from "@/guardrails/article";
import { MemoryCallLog } from "@/log/calllog";
import { acmeDataset, acmeScenarios } from "@/seed/acme";
import { createLlm } from "../llm";
import { createScriptedModel } from "../scripted/model";
import { scriptLibrary } from "../scripted/scripts";
import { runDrafting, type DraftingOutcome } from "./run";

const companies = acmeDataset.accounts.map((a) => ({ name: a.company.name, domain: a.company.domain }));

async function draft(gapId: "G1" | "G2" | "G3", variant?: string) {
  const g = acmeScenarios.gaps.find((x) => x.id === gapId)!;
  const c = createMockConnectors(acmeDataset);
  const log = new MemoryCallLog();
  const outcome = await runDrafting(
    {
      tenantId: acmeDataset.tenantId, draftId: `ad_${gapId}`,
      gap: { type: g.type, title: g.title, notes: "notes", relatedArticleIds: [...g.articleIds] },
      linkedTickets: g.ticketIds.map((id) => { const t = acmeDataset.tickets.find((x) => x.id === id)!; return { id, subject: t.subject, resolved: t.status === "resolved" }; }),
    },
    { llm: createLlm(createScriptedModel(scriptLibrary, { variant }), log), helpDesk: c.helpDesk, knowledgeBase: c.knowledgeBase, companies, log, tenant: TENANT_SETTINGS, simulated: true },
  );
  return { outcome, log };
}

const done = (o: DraftingOutcome) => {
  if (o.status !== "completed") throw new Error(o.reason);
  return o.draft;
};

describe("article drafting (scripted)", () => {
  it("G1: a new article where every sourced claim is verified, from staff-written sources", async () => {
    const d = done((await draft("G1")).outcome);
    expect(d.mode).toBe("new");
    const claims = d.blocks.flatMap((b) => b.claims);
    const sourced = claims.filter((c) => c.originalEvidenceType === "retrieved");
    expect(sourced.every((c) => c.citationStatus === "verified")).toBe(true);
    expect(sourced.every((c) => c.sources.every((s) => s.authoredBy !== "customer"))).toBe(true);
    // The one piece of advice without a source is flagged for the reviewer.
    expect(claims.filter((c) => c.flags.length).map((c) => [c.id, c.flags])).toEqual([["C7", ["unsupported"]]]);
    expect(d.textFlags.filter((f) => f.severity === "block")).toEqual([]);
    expect(d.markdown).toMatch(/^# Why an Automation stops running/);
    expect(d.markdown).toContain("1. Recreate the custom field");
    expect(d.markdown).not.toMatch(/AFO-|Northwind|Summit|Cedar/);
    expect(approvalBlockers(d)).toEqual(["1 flagged claim to remove or keep"]);
  });

  it("G2: an edit of the outdated article, with the target's current body for the diff", async () => {
    const d = done((await draft("G2")).outcome);
    expect(d.mode).toBe("edit");
    expect(d.targetArticle?.id).toBe("kb-103");
    expect(d.targetArticle?.body).toContain("You never need to re-authorize");
    expect(d.markdown).toContain("re-authorized every 180 days");
    expect(d.markdown).not.toContain("never need to re-authorize");
    expect(d.blocks.flatMap((b) => b.claims).filter((c) => c.flags.length)).toEqual([]);
    expect(approvalBlockers(d)).toEqual([]);
  });

  it("G1#bad: flags customer-only support and unfetched sources, and blocks customer names and ticket ids", async () => {
    const d = done((await draft("G1", "bad")).outcome);
    const byId = Object.fromEntries(d.blocks.flatMap((b) => b.claims).map((c) => [c.id, c]));
    expect(byId.C8!.flags).toEqual(["customer_only_support"]);
    expect(byId.C9).toMatchObject({ flags: ["unsupported"], citationStatus: "source_not_fetched" });
    expect(d.textFlags.filter((f) => f.severity === "block").map((f) => f.kind).sort()).toEqual(["internal_reference", "other_customer"]);
  });

  it("falls back honestly for a gap without a script", async () => {
    const d = done((await draft("G3")).outcome);
    expect(d.summaryOfChanges).toMatch(/^Simulated response/);
    expect(approvalBlockers(d).length).toBeGreaterThan(0);
  });

  it("only lets the agent read tickets linked to the gap", async () => {
    const { log } = await draft("G1");
    expect(log.tools.filter((t) => t.tool === "read_linked_ticket").map((t) => t.query)).toEqual(["AFO-1150", "AFO-1162"]);
  });
});

describe("drafting tools", () => {
  it("refuse tickets that aren't linked to the gap, and unknown tools", async () => {
    const { createDraftingExecutor } = await import("./tools");
    const { SourceRegistry } = await import("@/scope/registry");
    const c = createMockConnectors(acmeDataset);
    const exec = createDraftingExecutor({ tenantId: acmeDataset.tenantId, linkedTicketIds: ["AFO-1150"], helpDesk: c.helpDesk, knowledgeBase: c.knowledgeBase, registry: new SourceRegistry(), log: new MemoryCallLog(), ctx: { tenantId: acmeDataset.tenantId } });
    expect(await exec("read_linked_ticket", { ticket_id: "AFO-1203" })).toMatchObject({ isError: true, content: expect.stringContaining("isn't linked") });
    expect((await exec("create_kb_draft", { title: "x" })).isError).toBe(true);
    expect((await exec("read_linked_ticket", { ticket_id: "afo-1150" })).isError).toBe(false);
  });
});
