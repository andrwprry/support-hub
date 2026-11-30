import type { Article, ArticleSummary, ToolResult } from "@/domain";
import type { TenantScope } from "@/scope/scope";
import type { WriteReceipt } from "../shared/writes";

export interface KnowledgeBaseReader {
  readonly connector: string;
  searchArticles(scope: TenantScope, query: string, opts?: { limit?: number }): Promise<ToolResult<ArticleSummary[]>>;
  getArticle(scope: TenantScope, id: string): Promise<ToolResult<Article>>;
  listArticles(scope: TenantScope): Promise<ToolResult<ArticleSummary[]>>;
}

export interface ArticleDraftInput {
  title: string;
  body: string;
}

export interface KnowledgeBaseWriter {
  createDraft(article: ArticleDraftInput): Promise<WriteReceipt>;
  updateDraft(id: string, article: ArticleDraftInput): Promise<WriteReceipt>;
}
