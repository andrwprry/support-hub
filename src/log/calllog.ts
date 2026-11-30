/**
 * The single call log (Stage 2 §6.5). Metadata only, never content.
 * Serves as audit trail, retrieval timestamps, "sources searched" and cost record.
 */
import type { ToolResult } from "@/domain";
import type { LlmStep } from "@/config/models";
import type { TokenUsage } from "./cost";

export interface CallContext {
  tenantId: string;
  investigationId?: string;
  draftId?: string;
}

export interface LlmCallRecord extends CallContext, TokenUsage {
  id: string;
  step: LlmStep;
  model: string;
  promptVersion: string;
  costUsd: number | null;
  startedAt: string;
  durationMs: number;
  status: "ok" | "error" | "refusal";
  stopReason: string | null;
}

export interface ToolCallRecord extends CallContext {
  id: string;
  tool: string;
  connector: string;
  query: string | null;
  resourceIds: string[];
  resultCount: number;
  calledAt: string;
  durationMs: number;
  status: "ok" | "error";
  errorKind: string | null;
  redactions: number;
}

export interface CallLog {
  recordLlm(r: LlmCallRecord): Promise<void>;
  recordTool(r: ToolCallRecord): Promise<void>;
}

export class MemoryCallLog implements CallLog {
  readonly llm: LlmCallRecord[] = [];
  readonly tools: ToolCallRecord[] = [];
  async recordLlm(r: LlmCallRecord) {
    this.llm.push(r);
  }
  async recordTool(r: ToolCallRecord) {
    this.tools.push(r);
  }
}

let seq = 0;
export const newId = (prefix: string) => `${prefix}_${Date.now().toString(36)}${(seq++).toString(36).padStart(3, "0")}${Math.random().toString(36).slice(2, 6)}`;

/**
 * Runs a Reader call and logs it. Resource ids come from the result's sources, so the log
 * records exactly what was fetched without storing any content.
 */
export async function loggedToolCall<T>(
  log: CallLog,
  ctx: CallContext,
  meta: { tool: string; connector: string; query?: string },
  run: () => Promise<ToolResult<T>>,
  now: () => Date = () => new Date(),
): Promise<ToolResult<T>> {
  const started = now();
  const base = { ...ctx, id: newId("tc"), tool: meta.tool, connector: meta.connector, query: meta.query ?? null, calledAt: started.toISOString(), redactions: 0 };
  try {
    const result = await run();
    await log.recordTool({
      ...base,
      resourceIds: result.sources.map((s) => `${s.ref.kind}:${s.ref.externalId}`),
      resultCount: Array.isArray(result.data) ? result.data.length : 1,
      durationMs: now().getTime() - started.getTime(),
      status: "ok",
      errorKind: null,
    });
    return result;
  } catch (e) {
    await log.recordTool({
      ...base, resourceIds: [], resultCount: 0, durationMs: now().getTime() - started.getTime(),
      status: "error", errorKind: e instanceof Error ? e.name : "unknown",
    });
    throw e;
  }
}
