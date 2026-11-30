import { describe, expect, it } from "vitest";
import { Article, ArticleSummary } from "@/domain";
import type { TenantScope } from "@/scope/scope";
import { expectWellFormed } from "../shared/contract-helpers";
import type { KnowledgeBaseReader } from "./types";

export interface KbContractInput {
  reader: () => KnowledgeBaseReader;
  scope: TenantScope;
  wrongTenantScope: TenantScope;
  query: string;
  internalArticleId: string;
}

export function knowledgeBaseReaderContract(name: string, c: KbContractInput) {
  describe(`KnowledgeBaseReader contract: ${name}`, () => {
    it("searches articles", async () => {
      const r = await c.reader().searchArticles(c.scope, c.query);
      expectWellFormed(r);
      expect(r.data.length).toBeGreaterThan(0);
      r.data.forEach((a) => ArticleSummary.parse(a));
    });

    it("returns a full article whose body is in the model-visible text", async () => {
      const list = await c.reader().listArticles(c.scope);
      const first = list.data[0]!;
      const r = await c.reader().getArticle(c.scope, first.id);
      expectWellFormed(r);
      expect(r.text).toContain(Article.parse(r.data).body);
      expect(r.sources[0]?.ref.url).toBe(first.url);
    });

    it("preserves internal visibility", async () => {
      const r = await c.reader().getArticle(c.scope, c.internalArticleId);
      expect(r.sources[0]?.ref.visibility).toBe("internal");
    });

    it("refuses another tenant", async () => {
      await expect(c.reader().listArticles(c.wrongTenantScope)).rejects.toThrow(/scope/);
    });
  });
}
