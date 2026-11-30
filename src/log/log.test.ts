import { describe, expect, it } from "vitest";
import { openDb } from "@/db/client";
import { llmCalls, toolCalls } from "@/db/schema";
import { createMockConnectors } from "@/connectors/mock";
import { FIXTURE_TENANT, fixtures } from "@/seed/fixtures";
import { MemoryCallLog, loggedToolCall } from "./calllog";
import { costUsd } from "./cost";
import { DbCallLog } from "./db-calllog";

describe("costUsd", () => {
  it("prices Opus 5.5 tokens", () => {
    // 10k in @ $4/M + 2k out @ $20/M = 0.04 + 0.04
    expect(costUsd("claude-opus-5-5", { inputTokens: 10_000, outputTokens: 2_000, cacheReadTokens: 0, cacheWriteTokens: 0 })).toBe(0.08);
  });

  it("prices cache reads and writes", () => {
    expect(costUsd("claude-opus-5-5", { inputTokens: 0, outputTokens: 0, cacheReadTokens: 1_000_000, cacheWriteTokens: 1_000_000 })).toBe(5.2);
  });

  it("applies Haiku 5.5 long-prompt pricing above 100K", () => {
    const short = costUsd("claude-haiku-5-5", { inputTokens: 100_000, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 });
    const long = costUsd("claude-haiku-5-5", { inputTokens: 100_001, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 });
    expect(short).toBe(0.01);
    expect(long).toBeCloseTo(0.0500005, 6);
  });

  it("returns null for unpriced models instead of guessing", () => {
    expect(costUsd("unknown-model", { inputTokens: 1, outputTokens: 1, cacheReadTokens: 0, cacheWriteTokens: 0 })).toBeNull();
  });
});

describe("loggedToolCall", () => {
  const scope = { tenantId: FIXTURE_TENANT, ticketId: "T-1", accountId: "co_alpha" };

  it("logs resource ids and counts, not content", async () => {
    const log = new MemoryCallLog();
    const { helpDesk } = createMockConnectors(fixtures);
    await loggedToolCall(log, { tenantId: FIXTURE_TENANT, investigationId: "inv_1" }, { tool: "search_similar_tickets", connector: "mock", query: "calendar sync" },
      () => helpDesk.searchSimilarResolved(scope, "calendar sync"));
    const rec = log.tools[0]!;
    expect(rec.status).toBe("ok");
    expect(rec.resultCount).toBe(2);
    expect(rec.resourceIds).toEqual(expect.arrayContaining(["ticket:T-2", "ticket:T-3"]));
    expect(JSON.stringify(rec)).not.toMatch(/reconnected|authorization had expired/);
  });

  it("logs failures with the error kind and rethrows", async () => {
    const log = new MemoryCallLog();
    const { crm } = createMockConnectors(fixtures);
    await expect(
      loggedToolCall(log, { tenantId: FIXTURE_TENANT }, { tool: "get_account", connector: "mock" }, () => crm.getAccount({ ...scope, accountId: null })),
    ).rejects.toThrow();
    expect(log.tools[0]).toMatchObject({ status: "error", errorKind: "ScopeError", resourceIds: [] });
  });
});

describe("DbCallLog", () => {
  it("persists llm and tool calls to SQLite", async () => {
    const db = openDb(":memory:");
    const log = new DbCallLog(db);
    await log.recordLlm({
      id: "llm_1", tenantId: "t", investigationId: "inv_1", step: "investigation", model: "claude-opus-5-5", promptVersion: "investigation/v1",
      inputTokens: 10, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0, costUsd: 0.00014,
      startedAt: "2026-11-30T00:00:00.000Z", durationMs: 1200, status: "ok", stopReason: "end_turn",
    });
    await log.recordTool({
      id: "tc_1", tenantId: "t", investigationId: "inv_1", tool: "get_ticket", connector: "mock", query: null,
      resourceIds: ["ticket:T-1"], resultCount: 1, calledAt: "2026-11-30T00:00:00.000Z", durationMs: 3, status: "ok", errorKind: null, redactions: 0,
    });
    expect(db.select().from(llmCalls).all()).toHaveLength(1);
    expect(db.select().from(toolCalls).all()[0]?.resourceIds).toEqual(["ticket:T-1"]);
  });
});
