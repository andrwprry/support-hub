import type { Article, ArticleSummary, SourceRefInput, ToolResult } from "@/domain";
import { Article as ArticleSchema } from "@/domain";
import type { MockDataset } from "@/seed/types";
import type { TenantScope } from "@/scope/scope";
import type { ArticleDraftInput, KnowledgeBaseReader, KnowledgeBaseWriter } from "../kb/types";
import { systemClock, type Clock } from "../shared/clock";
import { NotFoundError, toolResult } from "../shared/result";
import { rank } from "../shared/search";
import type { WriteReceipt } from "../shared/writes";
import { assertTenant, iso } from "./guards";

const CONNECTOR = "mock";
const summary = ({ body: _body, ...s }: Article): ArticleSummary => s;

export class MockKnowledgeBase implements KnowledgeBaseReader, KnowledgeBaseWriter {
  readonly connector = CONNECTOR;
  readonly drafts = new Map<string, ArticleDraftInput>();

  constructor(private readonly ds: MockDataset, private readonly clock: Clock = systemClock) {}

  private ref(a: ArticleSummary, at: string): SourceRefInput {
    return { kind: "kb_article", connector: CONNECTOR, externalId: a.id, title: a.title, url: a.url, visibility: a.visibility, authoredBy: "staff", retrievedAt: at };
  }

  private listing(items: ArticleSummary[], header: string): ToolResult<ArticleSummary[]> {
    const at = iso(this.clock());
    return toolResult(
      items,
      items.map((a) => ({ ref: this.ref(a, at), text: `${a.title} (${a.visibility}) · updated ${a.updatedAt.slice(0, 10)} · ${a.url}` })),
      header,
    );
  }

  async searchArticles(scope: TenantScope, query: string, opts?: { limit?: number }) {
    assertTenant(this.ds, scope);
    const hits = rank(this.ds.articles, query, (a) => `${a.title} ${a.body}`).slice(0, Math.min(opts?.limit ?? 5, 10));
    return this.listing(hits.map(summary), `Help center search for "${query}": ${hits.length} found.`);
  }

  async listArticles(scope: TenantScope) {
    assertTenant(this.ds, scope);
    return this.listing(this.ds.articles.map(summary), `${this.ds.articles.length} articles.`);
  }

  async getArticle(scope: TenantScope, id: string): Promise<ToolResult<Article>> {
    assertTenant(this.ds, scope);
    const a = this.ds.articles.find((x) => x.id === id);
    if (!a) throw new NotFoundError(`article ${id} not found`);
    const parsed = ArticleSchema.parse(a);
    return toolResult(parsed, [{ ref: this.ref(parsed, iso(this.clock())), text: parsed.body }]);
  }

  async createDraft(article: ArticleDraftInput): Promise<WriteReceipt> {
    const id = `draft-${this.drafts.size + 1}`;
    this.drafts.set(id, article);
    return { destination: "mock help center (draft)", externalId: id, committedAt: iso(this.clock()) };
  }

  async updateDraft(id: string, article: ArticleDraftInput): Promise<WriteReceipt> {
    if (!this.drafts.has(id) && !this.ds.articles.some((a) => a.id === id)) throw new NotFoundError(`article ${id} not found`);
    this.drafts.set(id, article);
    return { destination: "mock help center (draft)", externalId: id, committedAt: iso(this.clock()) };
  }
}
