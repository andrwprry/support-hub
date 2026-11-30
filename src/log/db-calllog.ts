import type { Db } from "@/db/client";
import { llmCalls, toolCalls } from "@/db/schema";
import type { CallLog, LlmCallRecord, ToolCallRecord } from "./calllog";

export class DbCallLog implements CallLog {
  constructor(private readonly db: Db) {}

  async recordLlm(r: LlmCallRecord) {
    this.db.insert(llmCalls).values({
      id: r.id, tenantId: r.tenantId, investigationId: r.investigationId ?? null, draftId: r.draftId ?? null,
      step: r.step, model: r.model, promptVersion: r.promptVersion,
      inputTokens: r.inputTokens, outputTokens: r.outputTokens, cacheReadTokens: r.cacheReadTokens, cacheWriteTokens: r.cacheWriteTokens,
      costUsd: r.costUsd, startedAt: r.startedAt, durationMs: r.durationMs, status: r.status, stopReason: r.stopReason,
    }).run();
  }

  async recordTool(r: ToolCallRecord) {
    this.db.insert(toolCalls).values({
      id: r.id, tenantId: r.tenantId, investigationId: r.investigationId ?? null, draftId: r.draftId ?? null,
      tool: r.tool, connector: r.connector, query: r.query, resourceIds: r.resourceIds, resultCount: r.resultCount,
      calledAt: r.calledAt, durationMs: r.durationMs, status: r.status, errorKind: r.errorKind, redactions: r.redactions,
    }).run();
  }
}
