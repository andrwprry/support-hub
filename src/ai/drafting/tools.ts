/**
 * Drafting agent tools: read only the tickets linked to this gap (any account, contact details
 * as stored), plus help center search and reading. Read-only; no write tools exist here.
 */
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { HelpDeskReader } from "@/connectors/helpdesk/types";
import type { KnowledgeBaseReader } from "@/connectors/kb/types";
import { ModelArticleDraft } from "@/domain";
import { loggedToolCall, type CallContext, type CallLog } from "@/log/calllog";
import type { SourceRegistry } from "@/scope/registry";
import type { ToolExecution } from "../tools/investigation-tools";

export const SUBMIT_ARTICLE = "submit_article";

const schemas = {
  read_linked_ticket: z.object({ ticket_id: z.string().min(1).max(64) }).strict(),
  search_help_center: z.object({ query: z.string().min(2).max(200) }).strict(),
  get_article: z.object({ article_id: z.string().min(1).max(128) }).strict(),
};

const json = (s: z.ZodType) => {
  const { $schema: _s, ...rest } = z.toJSONSchema(s, { io: "input" }) as Record<string, unknown>;
  return rest as Anthropic.Tool.InputSchema;
};

export function draftingToolDefinitions(): Anthropic.Tool[] {
  return [
    { name: "read_linked_ticket", description: "Read the full thread of a ticket linked to this gap, including internal notes. Only linked tickets are available.", input_schema: json(schemas.read_linked_ticket) },
    { name: "search_help_center", description: "Search help center articles.", input_schema: json(schemas.search_help_center) },
    { name: "get_article", description: "Read the full body of a help center article.", input_schema: json(schemas.get_article) },
    { name: SUBMIT_ARTICLE, description: "Submit the finished article draft. Call this exactly once.", input_schema: json(ModelArticleDraft) },
  ];
}

export function createDraftingExecutor(d: {
  tenantId: string;
  linkedTicketIds: string[];
  helpDesk: HelpDeskReader;
  knowledgeBase: KnowledgeBaseReader;
  registry: SourceRegistry;
  log: CallLog;
  ctx: CallContext;
}) {
  const scope = { tenantId: d.tenantId };
  return async function execute(name: string, raw: unknown): Promise<ToolExecution> {
    if (!(name in schemas)) return { content: `Unknown tool "${name}".`, isError: true };
    const parsed = schemas[name as keyof typeof schemas].safeParse(raw ?? {});
    if (!parsed.success) return { content: `Invalid input for ${name}: ${z.prettifyError(parsed.error)}`, isError: true };
    const input = parsed.data as Record<string, string>;
    try {
      if (name === "read_linked_ticket") {
        const id = input.ticket_id!.trim().toUpperCase();
        if (!d.linkedTicketIds.includes(id)) return { content: `${id} isn't linked to this gap. Linked tickets: ${d.linkedTicketIds.join(", ")}.`, isError: true };
        const r = await loggedToolCall(d.log, d.ctx, { tool: name, connector: d.helpDesk.connector, query: id }, () => d.helpDesk.getTicket({ ...scope, ticketId: id, accountId: null }));
        return { content: d.registry.register(r), isError: false };
      }
      if (name === "search_help_center") {
        const r = await loggedToolCall(d.log, d.ctx, { tool: name, connector: d.knowledgeBase.connector, query: input.query }, () => d.knowledgeBase.searchArticles(scope, input.query!, { limit: 5 }));
        return { content: d.registry.register(r), isError: false };
      }
      const r = await loggedToolCall(d.log, d.ctx, { tool: name, connector: d.knowledgeBase.connector, query: input.article_id }, () => d.knowledgeBase.getArticle(scope, input.article_id!));
      return { content: d.registry.register(r), isError: false };
    } catch (e) {
      return { content: e instanceof Error && e.name === "NotFoundError" ? "Not found." : "The tool failed.", isError: true };
    }
  };
}
