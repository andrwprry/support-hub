/**
 * Article drafting workflow: prefetch the gap's related articles, let the agent read linked
 * tickets, then resolve every claim and check the rendered text (src/guardrails/article.ts).
 */
import type { HelpDeskReader } from "@/connectors/helpdesk/types";
import type { KnowledgeBaseReader } from "@/connectors/kb/types";
import type { TenantSettings } from "@/config/tenant";
import type { Article, ArticleDraft, GapType } from "@/domain";
import { ArticleDraft as ArticleDraftSchema, ModelArticleDraft } from "@/domain";
import { checkArticleText, renderMarkdown, resolveArticleBlocks } from "@/guardrails/article";
import { loggedToolCall, type CallLog } from "@/log/calllog";
import { SourceRegistry } from "@/scope/registry";
import type { createLlm } from "../llm";
import { runToolLoop, type LoopLimits } from "../loop";
import { loadPrompt, renderPrompt } from "../prompts";
import { SUBMIT_ARTICLE, createDraftingExecutor, draftingToolDefinitions } from "./tools";

export const DRAFTING_PROMPT_VERSION = "article-drafting/v1";

export interface DraftingInput {
  tenantId: string;
  draftId: string;
  gap: { type: GapType; title: string; notes: string; relatedArticleIds: string[] };
  linkedTickets: { id: string; subject: string; resolved: boolean }[];
}

export interface DraftingDeps {
  llm: ReturnType<typeof createLlm>;
  helpDesk: HelpDeskReader;
  knowledgeBase: KnowledgeBaseReader;
  companies: { name: string; domain: string }[];
  log: CallLog;
  tenant: TenantSettings;
  simulated: boolean;
  limits?: LoopLimits;
}

export type DraftingOutcome = { status: "completed"; draft: ArticleDraft } | { status: "failed"; reason: string };

export async function runDrafting(input: DraftingInput, deps: DraftingDeps): Promise<DraftingOutcome> {
  const ctx = { tenantId: input.tenantId, draftId: input.draftId };
  const registry = new SourceRegistry();
  const scope = { tenantId: input.tenantId };

  const related: Article[] = [];
  const relatedText: string[] = [];
  for (const id of input.gap.relatedArticleIds) {
    try {
      const r = await loggedToolCall(deps.log, ctx, { tool: "prefetch:get_article", connector: deps.knowledgeBase.connector, query: id }, () => deps.knowledgeBase.getArticle(scope, id));
      related.push(r.data);
      relatedText.push(registry.register(r));
    } catch {
      relatedText.push(`Article ${id} could not be loaded.`);
    }
  }

  const firstMessage = [
    `# Gap\n\n${input.gap.title}\n\nType: ${input.gap.type}\n\n${input.gap.notes}`,
    `# Linked tickets\n\n${input.linkedTickets.map((t) => `- ${t.id}${t.resolved ? " (resolved)" : ""}: ${t.subject}`).join("\n")}`,
    `# Related help center articles\n\n${relatedText.join("\n\n") || "None."}`,
  ].join("\n\n");

  const system = renderPrompt(loadPrompt(DRAFTING_PROMPT_VERSION), {
    company_name: deps.tenant.companyName, template: loadPrompt("article-template"), brand_voice: loadPrompt("brand-voice"),
  });

  const loop = await runToolLoop({
    llm: deps.llm, ctx, step: "article_drafting", promptVersion: DRAFTING_PROMPT_VERSION, system, firstMessage,
    tools: draftingToolDefinitions(),
    execute: createDraftingExecutor({ tenantId: input.tenantId, linkedTicketIds: input.linkedTickets.map((t) => t.id), helpDesk: deps.helpDesk, knowledgeBase: deps.knowledgeBase, registry, log: deps.log, ctx }),
    submitTool: SUBMIT_ARTICLE, schema: ModelArticleDraft,
    limits: deps.limits ?? { maxTurns: 12, maxToolCalls: 24, maxSubmitAttempts: 3 },
  });
  if (loop.status === "failed") return { status: "failed", reason: loop.reason.replace("The agent", "Drafting") };
  const m = loop.output;

  let target: ArticleDraft["targetArticle"] = null;
  if (m.mode === "edit") {
    const t = related.find((a) => a.id === m.targetArticleId) ??
      (await deps.knowledgeBase.getArticle(scope, m.targetArticleId!).then((r) => r.data).catch(() => null));
    if (!t) return { status: "failed", reason: `The draft edits ${m.targetArticleId}, which doesn't exist.` };
    target = { id: t.id, title: t.title, url: t.url, body: t.body };
  }

  const blocks = resolveArticleBlocks(m, registry);
  const markdown = renderMarkdown(m.title, blocks);
  const sources = registry.all();
  const draft = ArticleDraftSchema.parse({
    mode: m.mode, targetArticle: target, title: m.title, summaryOfChanges: m.summaryOfChanges, blocks, markdown, simulated: deps.simulated,
    textFlags: checkArticleText({
      markdown, companies: deps.companies, helpCenterPrefix: deps.tenant.helpCenterPublicPrefix,
      internalUrls: sources.filter((s) => s.visibility === "internal" && s.url).map((s) => s.url!),
    }),
  });
  return { status: "completed", draft };
}
