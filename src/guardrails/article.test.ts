import { describe, expect, it } from "vitest";
import { createMockConnectors } from "@/connectors/mock";
import type { ArticleDraft, ModelArticleDraft } from "@/domain";
import { SourceRegistry } from "@/scope/registry";
import { acmeDataset } from "@/seed/acme";
import { approvalBlockers, checkArticleText, renderMarkdown, resolveArticleBlocks } from "./article";

async function registry() {
  const reg = new SourceRegistry();
  const c = createMockConnectors(acmeDataset);
  reg.register(await c.knowledgeBase.getArticle({ tenantId: acmeDataset.tenantId }, "kb-102")); // S1 (staff)
  reg.register(await c.helpDesk.getTicket({ tenantId: acmeDataset.tenantId, ticketId: "AFO-1210", accountId: null })); // S2 ticket, S3.. messages
  return reg;
}

const claim = (id: string, over: Partial<ModelArticleDraft["blocks"][number]["claims"][number]> = {}) =>
  ({ id, text: "t", evidenceType: "retrieved" as const, sourceIds: ["S1"], quote: "This cannot be undone.", basedOn: [], ...over });

const model = (blocks: ModelArticleDraft["blocks"]): ModelArticleDraft => ({ mode: "new", title: "T", summaryOfChanges: "s", blocks });

describe("article claims", () => {
  it("accepts a sourced claim and exempts headings", async () => {
    const b = resolveArticleBlocks(model([
      { kind: "heading", claims: [claim("C1", { evidenceType: "inferred", sourceIds: [], quote: undefined })] },
      { kind: "paragraph", claims: [claim("C2")] },
    ]), await registry());
    expect(b[0]!.claims[0]!.flags).toEqual([]);
    expect(b[1]!.claims[0]).toMatchObject({ citationStatus: "verified", flags: [] });
  });

  it("flags claims with no valid source as unsupported", async () => {
    const b = resolveArticleBlocks(model([{ kind: "paragraph", claims: [claim("C1", { sourceIds: ["S99"] }), claim("C2", { evidenceType: "inferred", sourceIds: [], quote: undefined, basedOn: [] })] }]), await registry());
    expect(b[0]!.claims.map((c) => c.flags)).toEqual([["unsupported"], ["unsupported"]]);
  });

  it("flags claims supported only by customer-written text (T6)", async () => {
    const reg = await registry();
    const customerMsg = reg.all().find((s) => s.authoredBy === "customer")!;
    const b = resolveArticleBlocks(model([{ kind: "paragraph", claims: [claim("C1", { sourceIds: [customerMsg.id], quote: "I cleaned up some fields" })] }]), reg);
    expect(b[0]!.claims[0]!.flags).toEqual(["customer_only_support"]);
  });
});

describe("rendering", () => {
  it("renders headings, numbered steps, notes and skips removed claims", async () => {
    const b = resolveArticleBlocks(model([
      { kind: "heading", claims: [claim("C1", { text: "Fix it" })] },
      { kind: "step", claims: [claim("C2", { text: "First." })] },
      { kind: "step", claims: [claim("C3", { text: "Second." })] },
      { kind: "paragraph", claims: [claim("C4", { text: "Kept." }), claim("C5", { text: "Gone." })] },
      { kind: "note", claims: [claim("C6", { text: "Careful." })] },
    ]), await registry());
    b[3]!.claims[1]!.removed = true;
    expect(renderMarkdown("Title", b)).toBe("# Title\n\n## Fix it\n\n1. First.\n2. Second.\n\nKept.\n\n> **Note:** Careful.");
  });
});

describe("article text checks and approval", () => {
  const companies = acmeDataset.accounts.map((a) => ({ name: a.company.name, domain: a.company.domain }));
  it("blocks customer names, ticket ids and internal links in public articles", () => {
    const flags = checkArticleText({ markdown: "Northwind HVAC hit this in AFO-1150. See https://help.acmefieldops.example/internal/x", companies, helpCenterPrefix: "https://help.acmefieldops.example/articles/", internalUrls: ["https://help.acmefieldops.example/internal/"] });
    expect(flags.filter((f) => f.severity === "block").map((f) => f.kind).sort()).toEqual(["internal_link", "internal_reference", "other_customer"]);
  });

  it("blocks approval until flagged claims are removed or kept", async () => {
    const blocks = resolveArticleBlocks(model([{ kind: "paragraph", claims: [claim("C1"), claim("C2", { sourceIds: [] , evidenceType: "inferred", quote: undefined })] }]), await registry());
    const d: Pick<ArticleDraft, "blocks" | "textFlags"> = { blocks, textFlags: [] };
    expect(approvalBlockers(d)).toEqual(["1 flagged claim to remove or keep"]);
    blocks[0]!.claims[1]!.acknowledged = true;
    expect(approvalBlockers(d)).toEqual([]);
  });
});
