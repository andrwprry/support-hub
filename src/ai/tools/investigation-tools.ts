/**
 * Agent tools for one investigation. Built from Readers only, and closed over the scope, so
 * the model can never choose a tenant or account (Stage 2 §3.3, threats T1/T2).
 */
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { CallReader } from "@/connectors/calls/types";
import type { HelpDeskReader } from "@/connectors/helpdesk/types";
import type { KnowledgeBaseReader } from "@/connectors/kb/types";
import type { ToolResult } from "@/domain";
import { ModelInvestigationOutput } from "@/domain";
import { loggedToolCall, type CallContext, type CallLog } from "@/log/calllog";
import type { SourceRegistry } from "@/scope/registry";
import type { InvestigationScope } from "@/scope/scope";

export interface InvestigationReaders {
  helpDesk: HelpDeskReader;
  knowledgeBase: KnowledgeBaseReader;
  calls: CallReader;
}

export interface ToolExecution {
  content: string;
  isError: boolean;
}

export const SUBMIT_TOOL = "submit_investigation";

const Query = z.object({ query: z.string().min(2).max(200).describe("Keywords to search for") }).strict();
const ArticleId = z.object({ article_id: z.string().min(1).max(128).describe("Article id from a help center search result") }).strict();
const Empty = z.object({}).strict();

interface ToolSpec<I extends z.ZodType> {
  description: string;
  input: I;
  connector: (r: InvestigationReaders) => string;
  run: (r: InvestigationReaders, scope: InvestigationScope, input: z.infer<I>) => Promise<ToolResult<unknown>>;
  query?: (input: z.infer<I>) => string | undefined;
}

const spec = <I extends z.ZodType>(s: ToolSpec<I>) => s;

export const TOOL_SPECS = {
  search_similar_tickets: spec({
    description: "Search resolved tickets (from all accounts) that look similar. Results include how they were resolved. Contact details are removed.",
    input: Query, connector: (r) => r.helpDesk.connector, query: (i) => i.query,
    run: (r, s, i) => r.helpDesk.searchSimilarResolved(s, i.query, { limit: 5 }),
  }),
  search_help_center: spec({
    description: "Search help center articles. Returns titles, visibility (shareable or internal) and URLs. Use get_article to read one.",
    input: Query, connector: (r) => r.knowledgeBase.connector, query: (i) => i.query,
    run: (r, s, i) => r.knowledgeBase.searchArticles(s, i.query, { limit: 5 }),
  }),
  get_article: spec({
    description: "Read the full body of a help center article.",
    input: ArticleId, connector: (r) => r.knowledgeBase.connector, query: (i) => i.article_id,
    run: (r, s, i) => r.knowledgeBase.getArticle(s, i.article_id),
  }),
  list_calls: spec({
    description: "List recorded calls with this ticket's account: summaries and action items.",
    input: Empty, connector: (r) => r.calls.connector,
    run: (r, s) => r.calls.listCalls(s),
  }),
  search_call_transcripts: spec({
    description: "Keyword search in this account's call transcripts. Returns exact quotes with speaker and date. No match means nothing was found in the calls searched, not that it never happened.",
    input: Query, connector: (r) => r.calls.connector, query: (i) => i.query,
    run: (r, s, i) => r.calls.searchTranscripts(s, i.query),
  }),
} as const;

export type InvestigationToolName = keyof typeof TOOL_SPECS;

function jsonSchema(schema: z.ZodType): Anthropic.Tool.InputSchema {
  const { $schema: _s, ...rest } = z.toJSONSchema(schema, { io: "input" }) as Record<string, unknown>;
  return rest as Anthropic.Tool.InputSchema;
}

export function investigationToolDefinitions(): Anthropic.Tool[] {
  const read = Object.entries(TOOL_SPECS).map(([name, s]) => ({ name, description: s.description, input_schema: jsonSchema(s.input) }));
  return [
    ...read,
    {
      name: SUBMIT_TOOL,
      description: "Submit the finished investigation. Call this exactly once, when you are done. Do not write the result as text.",
      input_schema: jsonSchema(ModelInvestigationOutput),
    },
  ];
}

export function createToolExecutor(deps: {
  scope: InvestigationScope;
  readers: InvestigationReaders;
  registry: SourceRegistry;
  log: CallLog;
  ctx: CallContext;
}) {
  return async function execute(name: string, rawInput: unknown): Promise<ToolExecution> {
    if (!(name in TOOL_SPECS)) return { content: `Unknown tool "${name}". Available tools: ${Object.keys(TOOL_SPECS).join(", ")}.`, isError: true };
    const s = TOOL_SPECS[name as InvestigationToolName] as ToolSpec<z.ZodType>;
    const parsed = s.input.safeParse(rawInput ?? {});
    if (!parsed.success) return { content: `Invalid input for ${name}: ${z.prettifyError(parsed.error)}`, isError: true };
    try {
      const result = await loggedToolCall(deps.log, deps.ctx, { tool: name, connector: s.connector(deps.readers), query: s.query?.(parsed.data) },
        () => s.run(deps.readers, deps.scope, parsed.data));
      return { content: deps.registry.register(result), isError: false };
    } catch (e) {
      const kind = e instanceof Error ? e.name : "Error";
      const message =
        kind === "ScopeError" ? "That isn't available for this ticket's account."
        : kind === "NotFoundError" ? "Not found."
        : "The tool failed. Continue with the information you have and note what could not be checked.";
      return { content: message, isError: true };
    }
  };
}
