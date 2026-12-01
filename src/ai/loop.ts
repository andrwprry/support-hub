/**
 * Shared agent loop: read-only tools, a submit tool validated by a Zod schema, and hard limits.
 * Used by the investigation and article drafting agents. The model's output only ever comes
 * back as validated data; nothing here can write anywhere.
 */
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { LlmStep } from "@/config/models";
import type { CallContext } from "@/log/calllog";
import type { createLlm } from "./llm";
import type { ToolExecution } from "./tools/investigation-tools";

export interface LoopLimits {
  maxTurns: number;
  maxToolCalls: number;
  maxSubmitAttempts: number;
}

export type LoopResult<T> = { status: "submitted"; output: T } | { status: "failed"; reason: string };

export async function runToolLoop<S extends z.ZodType>(i: {
  llm: ReturnType<typeof createLlm>;
  ctx: CallContext;
  step: LlmStep;
  promptVersion: string;
  system: string;
  firstMessage: string;
  tools: Anthropic.Tool[];
  execute: (name: string, input: unknown) => Promise<ToolExecution>;
  submitTool: string;
  schema: S;
  limits: LoopLimits;
}): Promise<LoopResult<z.infer<S>>> {
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: i.firstMessage }];
  let toolCalls = 0;
  let submitAttempts = 0;
  let nudged = false;

  for (let turn = 0; turn < i.limits.maxTurns; turn++) {
    const res = await i.llm({ ctx: i.ctx, step: i.step, promptVersion: i.promptVersion, params: { system: i.system, messages, tools: i.tools } });
    if (res.stop_reason === "refusal") return { status: "failed", reason: "The model declined this request." };
    messages.push({ role: "assistant", content: res.content });

    const uses = res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
    if (uses.length === 0) {
      if (nudged) return { status: "failed", reason: "The model stopped without submitting a result." };
      nudged = true;
      messages.push({ role: "user", content: `Call ${i.submitTool} with your result.` });
      continue;
    }

    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const use of uses) {
      if (use.name === i.submitTool) {
        submitAttempts++;
        const parsed = i.schema.safeParse(use.input);
        if (parsed.success) return { status: "submitted", output: parsed.data };
        results.push({ type: "tool_result", tool_use_id: use.id, is_error: true, content: `The result didn't validate. Fix these and submit again:\n${z.prettifyError(parsed.error)}` });
        if (submitAttempts >= i.limits.maxSubmitAttempts) return { status: "failed", reason: "The submitted result didn't validate after several attempts." };
        continue;
      }
      if (++toolCalls > i.limits.maxToolCalls) {
        results.push({ type: "tool_result", tool_use_id: use.id, is_error: true, content: `Tool budget reached. Submit your result now with ${i.submitTool}.` });
        continue;
      }
      const r = await i.execute(use.name, use.input);
      results.push({ type: "tool_result", tool_use_id: use.id, content: r.content, ...(r.isError ? { is_error: true } : {}) });
    }
    messages.push({ role: "user", content: results });
  }
  return { status: "failed", reason: "The agent hit its turn limit before submitting." };
}
