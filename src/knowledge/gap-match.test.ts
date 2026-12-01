import { describe, expect, it } from "vitest";
import { AUTO_MERGE, SUGGEST, impactScore, maxSeverity, similarity } from "./gap-match";

const g1 = { type: "missing" as const, title: "What happens to Automations when a referenced custom field is deleted", relatedArticleIds: ["kb-101", "kb-102"] };

describe("gap similarity", () => {
  it("auto-merges the same gap phrased differently by two investigations", () => {
    const c = { type: "missing" as const, title: "What happens to Automations when a custom field in their conditions is deleted", relatedArticleIds: ["kb-101", "kb-102"] };
    expect(similarity(c, g1)).toBeGreaterThanOrEqual(AUTO_MERGE);
  });

  it("auto-merges when titles differ more but the articles and type match", () => {
    const seed = { type: "unclear" as const, title: "SSO setup omits the NameID format step (workaround only in internal notes)", relatedArticleIds: ["kb-109", "kb-110"] };
    const c = { type: "unclear" as const, title: "SSO setup article doesn't cover the NameID format", relatedArticleIds: ["kb-109", "kb-110"] };
    expect(similarity(c, seed)).toBeGreaterThanOrEqual(AUTO_MERGE);
  });

  it("keeps unrelated gaps apart", () => {
    const csv = { type: "missing" as const, title: "Exporting invoices to CSV", relatedArticleIds: [] };
    expect(similarity(csv, g1)).toBeLessThan(SUGGEST);
  });

  it("only suggests (doesn't auto-merge) a weaker match", () => {
    const c = { type: "unclear" as const, title: "Automations documentation is unclear about conditions", relatedArticleIds: ["kb-101"] };
    const s = similarity(c, g1);
    expect(s).toBeGreaterThanOrEqual(SUGGEST);
    expect(s).toBeLessThan(AUTO_MERGE);
  });

  it("never merges a feature request with a documentation gap", () => {
    expect(similarity({ type: "product_gap", title: g1.title, relatedArticleIds: g1.relatedArticleIds }, g1)).toBe(0);
  });
});

describe("ranking", () => {
  it("weights distinct customers and severity", () => {
    expect(impactScore({ tickets: 5, accounts: 3, severity: "high" })).toBe(22);
    expect(impactScore({ tickets: 5, accounts: 1, severity: "high" })).toBe(14);
    expect(impactScore({ tickets: 5, accounts: 3, severity: "low" })).toBe(11);
    expect(maxSeverity("medium", "high")).toBe("high");
  });
});
