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
  /** Registry id of the source whose key starts with `prefix` and whose text contains `quote`. */
  srcWith: (prefix: string, quote: string) => string;
  /** Script key: the ticket id for investigations, e.g. "draft:G1" for article drafts. */
  ticketId: string;
  subject: string;
  firstMessage: string;
}

export type ToolCall = { name: string; input: Record<string, unknown> };
export type ScriptStep =
  | { say?: string; tools: ToolCall[] | ((c: ScriptContext) => ToolCall[]) }
  | { say?: string; submit: (c: ScriptContext) => unknown };

export type Script = ScriptStep[];
export type ScriptLibrary = {
  scripts: Record<string, Script>;
  fallback: (key: string) => Script;
  /** Picks the script key from the first user message. Defaults to the ticket in an investigation. */
  keyOf?: (firstMessage: string) => string | undefined;
};

const ticketKey = (text: string) => /\[S\d+ ticket:([^\]]+)\]/.exec(text)?.[1];

function textOf(m: Anthropic.MessageParam): string {
  if (typeof m.content === "string") return m.content;
  return m.content
    .map((b) => (b.type === "text" ? b.text : b.type === "tool_result" ? (typeof b.content === "string" ? b.content : JSON.stringify(b.content)) : ""))
    .join("\n");
}

/** Every "[S3 kind:id] title\ntext" block the model has been shown. */
function sourceBlocks(messages: Anthropic.MessageParam[]): { id: string; key: string; text: string }[] {
  const out: { id: string; key: string; text: string }[] = [];
  for (const m of messages.filter((x) => x.role === "user")) {
    const text = textOf(m);
    const re = /\[(S\d+) ([a-z_]+:[^\]]+)\][^\n]*\n([\s\S]*?)(?=\n\n\[S\d+ |$)/g;
    for (const b of text.matchAll(re)) out.push({ id: b[1]!, key: b[2]!, text: b[3]! });
  }
  return out;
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
    const firstText = first ? textOf(first) : "";
    const ticketId = (library.keyOf ?? ticketKey)(firstText);
    if (!ticketId) throw new Error("Scripted model: couldn't tell which script to play from the first message.");
    const script = (opts.variant && library.scripts[`${ticketId}#${opts.variant}`]) || library.scripts[ticketId] || library.fallback(ticketId);

    const turn = params.messages.filter((m) => m.role === "assistant").length;
    const step = script[Math.min(turn, script.length - 1)]!;
    const index = sourceIndex(params.messages);
    const subject = /\[S\d+ ticket:[^\]]+\] Ticket [^:]+: (.+?) \(/.exec(firstText)?.[1] ?? ticketId;
    const blocks = sourceBlocks(params.messages);
    const ctx: ScriptContext = {
      ticketId,
      subject,
      firstMessage: firstText,
      srcWith: (prefix, quote) => {
        const hit = blocks.find((b) => b.key.startsWith(prefix) && b.text.includes(quote));
        if (!hit) throw new Error(`Scripted model: no fetched source ${prefix}* contains "${quote}".`);
        return hit.id;
      },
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
    const submitName = params.tools?.some((t) => "name" in t && t.name === "submit_article") ? "submit_article" : "submit_investigation";
    const calls: ToolCall[] = "tools" in step ? (typeof step.tools === "function" ? step.tools(ctx) : step.tools) : [{ name: submitName, input: step.submit(ctx) as Record<string, unknown> }];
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
