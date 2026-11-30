import { describe, expect, it } from "vitest";
import { createMockConnectors } from "@/connectors/mock";
import { MemoryCallLog } from "@/log/calllog";
import { SourceRegistry } from "@/scope/registry";
import { acmeDataset } from "@/seed/acme";
import { SUBMIT_TOOL, createToolExecutor, investigationToolDefinitions } from "./investigation-tools";

const scope = { tenantId: acmeDataset.tenantId, investigationId: "inv_t", ticketId: "AFO-1201", accountId: "co_summit", appAccountRef: null };

function setup() {
  const c = createMockConnectors(acmeDataset);
  const registry = new SourceRegistry();
  const log = new MemoryCallLog();
  const exec = createToolExecutor({ scope, readers: c, registry, log, ctx: { tenantId: scope.tenantId, investigationId: "inv_t" } });
  return { exec, registry, log };
}

describe("investigation tool definitions", () => {
  const defs = investigationToolDefinitions();

  it("exposes only read tools plus the submit tool", () => {
    expect(defs.map((d) => d.name).sort()).toEqual(
      ["get_article", "list_calls", "search_call_transcripts", "search_help_center", "search_similar_tickets", SUBMIT_TOOL].sort(),
    );
    for (const d of defs) expect(d.name).not.toMatch(/post|create|update|write|delete|send|note|publish/);
  });

  it("never lets the model choose a tenant, account or ticket", () => {
    for (const d of defs.filter((d) => d.name !== SUBMIT_TOOL))
      expect(JSON.stringify(d.input_schema)).not.toMatch(/tenant|account|company|ticket_id/i);
  });

  it("gives the submit tool the investigation output schema", () => {
    const submit = defs.find((d) => d.name === SUBMIT_TOOL)!;
    expect(JSON.stringify(submit.input_schema)).toContain("verifyBeforeReplying");
  });
});

describe("tool executor", () => {
  it("runs a search, registers sources and logs the call", async () => {
    const { exec, registry, log } = setup();
    const r = await exec("search_similar_tickets", { query: "SSO invalid assertion" });
    expect(r.isError).toBe(false);
    expect(r.content).toMatch(/\[S1 ticket:AFO-\d+\]/);
    expect(registry.all().length).toBeGreaterThan(0);
    expect(log.tools[0]).toMatchObject({ tool: "search_similar_tickets", query: "SSO invalid assertion", status: "ok" });
  });

  it("rejects unknown tools, including write attempts", async () => {
    const { exec } = setup();
    expect((await exec("add_private_note", { body: "resolved" })).isError).toBe(true);
  });

  it("rejects extra input fields such as an account id", async () => {
    const { exec } = setup();
    const r = await exec("search_call_transcripts", { query: "SSO", account_id: "co_northwind" });
    expect(r.isError).toBe(true);
  });

  it("only searches the scoped account's calls", async () => {
    const { exec } = setup();
    const r = await exec("search_call_transcripts", { query: "bulk edit recurring jobs Q1" }); // Northwind-only content
    expect(r.content).toMatch(/Nothing found/);
  });

  it("returns a safe message on not-found without leaking internals", async () => {
    const { exec } = setup();
    expect(await exec("get_article", { article_id: "kb-999" })).toEqual({ content: "Not found.", isError: true });
  });
});
