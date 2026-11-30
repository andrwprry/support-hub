/**
 * Thin wrapper around the Messages API that records every call (tokens, cost, timing) to the call log.
 * The `create` function is injected so tests never hit the network; production passes
 * `(p) => client.messages.create(p)` (wired in Phase 1 together with refusal fallbacks).
 */
import type Anthropic from "@anthropic-ai/sdk";
import { STEP_MODELS, type LlmStep } from "@/config/models";
import { newId, type CallContext, type CallLog } from "@/log/calllog";
import { costUsd } from "@/log/cost";

export type CreateMessage = (params: Anthropic.MessageCreateParamsNonStreaming) => Promise<Anthropic.Message>;

export interface LlmCallInput {
  ctx: CallContext;
  step: LlmStep;
  promptVersion: string;
  params: Omit<Anthropic.MessageCreateParamsNonStreaming, "model" | "max_tokens" | "output_config"> &
    Partial<Pick<Anthropic.MessageCreateParamsNonStreaming, "output_config">>;
}

export function createLlm(create: CreateMessage, log: CallLog, now: () => Date = () => new Date()) {
  return async function call({ ctx, step, promptVersion, params }: LlmCallInput): Promise<Anthropic.Message> {
    const cfg = STEP_MODELS[step];
    const started = now();
    const record = { ...ctx, id: newId("llm"), step, promptVersion, startedAt: started.toISOString() };
    try {
      const res = await create({
        ...params,
        model: cfg.model,
        max_tokens: cfg.maxTokens,
        output_config: { effort: cfg.effort, ...params.output_config },
      });
      const usage = {
        inputTokens: res.usage.input_tokens,
        outputTokens: res.usage.output_tokens,
        cacheReadTokens: res.usage.cache_read_input_tokens ?? 0,
        cacheWriteTokens: res.usage.cache_creation_input_tokens ?? 0,
      };
      // Cost by the model that actually served the request (may differ after a fallback).
      await log.recordLlm({
        ...record, ...usage, model: res.model, costUsd: costUsd(res.model, usage),
        durationMs: now().getTime() - started.getTime(),
        status: res.stop_reason === "refusal" ? "refusal" : "ok", stopReason: res.stop_reason,
      });
      return res;
    } catch (e) {
      await log.recordLlm({
        ...record, model: cfg.model, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0,
        costUsd: 0, durationMs: now().getTime() - started.getTime(), status: "error", stopReason: null,
      });
      throw e;
    }
  };
}
