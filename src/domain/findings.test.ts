import { describe, expect, it } from "vitest";
import { Finding, ModelFinding } from "./findings";

const base = { id: "F1", statement: "The automation is enabled.", sourceIds: [], basedOn: [] };

describe("ModelFinding", () => {
  it("accepts a retrieved finding with a source and quote", () => {
    expect(ModelFinding.safeParse({ ...base, evidenceType: "retrieved", sourceIds: ["S1"], quote: "enabled: true" }).success).toBe(true);
  });

  it("rejects a retrieved finding without a quote", () => {
    const r = ModelFinding.safeParse({ ...base, evidenceType: "retrieved", sourceIds: ["S1"] });
    expect(r.success).toBe(false);
  });

  it("rejects a retrieved finding without sources", () => {
    expect(ModelFinding.safeParse({ ...base, evidenceType: "retrieved", quote: "x" }).success).toBe(false);
  });

  it("rejects an inferred finding based on nothing", () => {
    expect(ModelFinding.safeParse({ ...base, evidenceType: "inferred" }).success).toBe(false);
  });

  it("accepts an inferred finding based on another finding", () => {
    expect(ModelFinding.safeParse({ ...base, id: "F2", evidenceType: "inferred", basedOn: ["F1"] }).success).toBe(true);
  });

  it("rejects a finding based on itself", () => {
    expect(ModelFinding.safeParse({ ...base, evidenceType: "inferred", basedOn: ["F1"] }).success).toBe(false);
  });

  it("rejects source ids that are not registry ids", () => {
    expect(
      ModelFinding.safeParse({ ...base, evidenceType: "retrieved", sourceIds: ["ticket-4821"], quote: "x" }).success,
    ).toBe(false);
  });
});

describe("Finding (resolved)", () => {
  const source = {
    id: "S1", kind: "kb_article", connector: "mock", externalId: "kb-1", title: "SSO setup",
    visibility: "shareable", authoredBy: "staff", retrievedAt: "2026-11-30T10:00:00Z",
  } as const;
  const resolved = {
    ...base, evidenceType: "retrieved", sourceIds: ["S1"], quote: "q", sources: [source],
    retrievedAt: "2026-11-30T10:00:00Z", citationStatus: "verified", originalEvidenceType: "retrieved",
  } as const;

  it("accepts a verified retrieved finding", () => {
    expect(Finding.safeParse(resolved).success).toBe(true);
  });

  it("rejects a retrieved finding whose citation is not verified", () => {
    expect(Finding.safeParse({ ...resolved, citationStatus: "quote_not_found" }).success).toBe(false);
  });

  it("accepts a downgraded finding shown as inferred", () => {
    expect(
      Finding.safeParse({ ...resolved, evidenceType: "inferred", citationStatus: "quote_not_found" }).success,
    ).toBe(true);
  });

  it("rejects cited ids that were not resolved to sources", () => {
    expect(Finding.safeParse({ ...resolved, sourceIds: ["S1", "S2"] }).success).toBe(false);
  });
});
