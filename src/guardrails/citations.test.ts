import { describe, expect, it } from "vitest";
import { createMockConnectors } from "@/connectors/mock";
import type { ModelFinding } from "@/domain";
import { SourceRegistry } from "@/scope/registry";
import { acmeDataset } from "@/seed/acme";
import { capConfidence, resolveFindings } from "./citations";

async function registryWithArticle() {
  const reg = new SourceRegistry();
  const c = createMockConnectors(acmeDataset, () => new Date("2026-11-30T12:00:00Z"));
  reg.register(await c.knowledgeBase.getArticle({ tenantId: acmeDataset.tenantId }, "kb-110")); // S1
  return reg;
}

const f = (over: Partial<ModelFinding>): ModelFinding => ({ id: "F1", statement: "s", evidenceType: "retrieved", sourceIds: ["S1"], basedOn: [], ...over });

describe("resolveFindings", () => {
  it("verifies a retrieved finding whose quote is in the cited source", async () => {
    const [r] = resolveFindings([f({ quote: "Password logins (and 2FA for password logins) are separate from SSO" })], await registryWithArticle());
    expect(r).toMatchObject({ evidenceType: "retrieved", citationStatus: "verified", retrievedAt: "2026-11-30T12:00:00.000Z" });
    expect(r!.sources[0]?.externalId).toBe("kb-110");
  });

  it("tolerates case, whitespace and curly quotes", async () => {
    const [r] = resolveFindings([f({ quote: "“INVALID ASSERTION”   usually means" })], await registryWithArticle());
    expect(r!.citationStatus).toBe("verified");
  });

  it("downgrades a citation of a source that was never fetched", async () => {
    const [r] = resolveFindings([f({ sourceIds: ["S7"], quote: "anything" })], await registryWithArticle());
    expect(r).toMatchObject({ evidenceType: "inferred", citationStatus: "source_not_fetched", originalEvidenceType: "retrieved", sourceIds: [] });
  });

  it("downgrades a misquote", async () => {
    const [r] = resolveFindings([f({ quote: "2FA enforcement breaks SSO sign-in" })], await registryWithArticle());
    expect(r).toMatchObject({ evidenceType: "inferred", citationStatus: "quote_not_found" });
  });

  it("drops forward basedOn references", async () => {
    const reg = await registryWithArticle();
    const out = resolveFindings([
      f({ id: "F1", evidenceType: "inferred", sourceIds: [], basedOn: ["F2"] }),
      f({ id: "F2", quote: "invalid assertion" }),
    ], reg);
    expect(out[0]!.basedOn).toEqual([]);
  });

  it("marks an inferred finding whose cited source wasn't fetched", async () => {
    const [r] = resolveFindings([f({ evidenceType: "inferred", sourceIds: ["S9"], basedOn: [] })], await registryWithArticle());
    expect(r!.citationStatus).toBe("source_not_fetched");
  });
});

describe("capConfidence", () => {
  it("caps at low with no verified findings", async () => {
    const out = resolveFindings([f({ quote: "not in source" })], await registryWithArticle());
    expect(capConfidence("high", out)).toBe("low");
  });

  it("caps at medium when any citation was downgraded", async () => {
    const reg = await registryWithArticle();
    const out = resolveFindings([f({ id: "F1", quote: "invalid assertion" }), f({ id: "F2", sourceIds: ["S5"], quote: "x" })], reg);
    expect(capConfidence("high", out)).toBe("medium");
  });

  it("never raises confidence", async () => {
    const out = resolveFindings([f({ quote: "invalid assertion" })], await registryWithArticle());
    expect(capConfidence("low", out)).toBe("low");
    expect(capConfidence("high", out)).toBe("high");
  });
});
