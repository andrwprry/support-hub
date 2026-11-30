/**
 * Scripted stand-in for the Messages API (LLM_PROVIDER=mock). It plays back hand-written
 * investigations: tool calls that really run against the mock connectors, then a final
 * submission. Sources are referenced by key ("kb_article:kb-110") and resolved to the
 * registry ids the run actually assigned, exactly as a real model would read them.
 *
 * It costs nothing and is deterministic. It says nothing about real AI quality.
 */
import type Anthropic from "@anthropic-ai/sdk";
import type { ModelInvestigationOutput } from "@/domain";
import type { CreateMessage } from "../llm";

export const SCRIPTED_MODEL_ID = "scripted-mock";

export interface ScriptContext {
  /**
   * Registry id for a source key seen in earlier tool results, e.g. src("kb_article:kb-110") → "S4".
   * A trailing "*" matches by prefix, e.g. src("ticket_message:AFO-1202#*").
   */
  src: (key: string) => string;
  ticketId: string;
  subject: string;
}

export type ToolCall = { name: string; input: Record<string, unknown> };
export type ScriptStep =
  | { say?: string; tools: ToolCall[] | ((c: ScriptContext) => ToolCall[]) }
  | { say?: string; submit: (c: ScriptContext) => unknown };

export type Script = ScriptStep[];
export type ScriptLibrary = { scripts: Record<string, Script>; fallback: (ticketId: string) => Script };

function textOf(m: Anthropic.MessageParam): string {
  if (typeof m.content === "string") return m.content;
  return m.content
    .map((b) => (b.type === "text" ? b.text : b.type === "tool_result" ? (typeof b.content === "string" ? b.content : JSON.stringify(b.content)) : ""))
    .join("\n");
}

function sourceIndex(messages: Anthropic.MessageParam[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const m of messages.filter((x) => x.role === "user"))
    for (const match of textOf(m).matchAll(/\[(S\d+) ([a-z_]+:[^\]]+)\]/g)) map.set(match[2]!, match[1]!);
  return map;
}

export function createScriptedModel(library: ScriptLibrary, opts: { variant?: string } = {}): CreateMessage {
  return async (params) => {
    const first = params.messages[0];
    const ticketId = first ? /\[S\d+ ticket:([^\]]+)\]/.exec(textOf(first))?.[1] : undefined;
    if (!ticketId) throw new Error("Scripted model: no ticket found in the first message.");
    const script = (opts.variant && library.scripts[`${ticketId}#${opts.variant}`]) || library.scripts[ticketId] || library.fallback(ticketId);

    const turn = params.messages.filter((m) => m.role === "assistant").length;
    const step = script[Math.min(turn, script.length - 1)]!;
    const index = sourceIndex(params.messages);
    const subject = /\[S\d+ ticket:[^\]]+\] Ticket [^:]+: (.+?) \(/.exec(textOf(first!))?.[1] ?? ticketId;
    const ctx: ScriptContext = {
      ticketId,
      subject,
      src: (key) => {
        const id = key.endsWith("*")
          ? [...index.entries()].find(([k]) => k.startsWith(key.slice(0, -1)))?.[1]
          : index.get(key);
        if (!id) throw new Error(`Scripted model: source ${key} was not fetched before it was cited.`);
        return id;
      },
    };

    const content: Anthropic.ContentBlock[] = [];
    if (step.say) content.push({ type: "text", text: step.say, citations: null } as Anthropic.TextBlock);
    const calls: ToolCall[] = "tools" in step ? (typeof step.tools === "function" ? step.tools(ctx) : step.tools) : [{ name: "submit_investigation", input: step.submit(ctx) as Record<string, unknown> }];
    calls.forEach((c, i) => content.push({ type: "tool_use", id: `toolu_scripted_${turn}_${i}`, name: c.name, input: c.input } as Anthropic.ToolUseBlock));

    return {
      id: `msg_scripted_${ticketId}_${turn}`, type: "message", role: "assistant", model: SCRIPTED_MODEL_ID, content,
      stop_reason: "tool_use", stop_sequence: null,
      usage: { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
    } as unknown as Anthropic.Message;
  };
}

/** Type helper so scripts are checked against the real output schema. */
export const output = (o: ModelInvestigationOutput) => o;
