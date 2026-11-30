import { describe, expect, it } from "vitest";
import { FIXTURE_TENANT, fixtures } from "@/seed/fixtures";
import { callReaderContract } from "../calls/contract";
import { crmReaderContract } from "../crm/contract";
import { helpDeskReaderContract } from "../helpdesk/contract";
import { knowledgeBaseReaderContract } from "../kb/contract";
import { createMockConnectors } from "./index";

const clock = () => new Date("2026-11-30T12:00:00Z");
const make = () => createMockConnectors(fixtures, clock);

const scope = { tenantId: FIXTURE_TENANT, ticketId: "T-1", accountId: "co_alpha" };
const wrongTenant = { ...scope, tenantId: "tenant_other" };
const noAccount = { ...scope, accountId: null };

helpDeskReaderContract("mock", {
  reader: () => make().helpDesk,
  scope,
  mismatchedAccountScope: { ...scope, accountId: "co_beta" },
  wrongTenantScope: wrongTenant,
  similarQuery: "calendar sync",
  unrelatedQuery: "invoice export pdf",
});

knowledgeBaseReaderContract("mock", {
  reader: () => make().knowledgeBase,
  scope: { tenantId: FIXTURE_TENANT },
  wrongTenantScope: { tenantId: "tenant_other" },
  query: "calendar",
  internalArticleId: "kb-2",
});

crmReaderContract("mock", {
  reader: () => make().crm,
  scope,
  noAccountScope: noAccount,
  wrongTenantScope: wrongTenant,
});

callReaderContract("mock", {
  reader: () => make().calls,
  scope,
  noAccountScope: noAccount,
  query: "calendar sync",
  otherAccountOnlyQuery: "rely heavily",
  ownCallIds: ["call_a1"],
});

describe("mock writers", () => {
  it("records private notes with a receipt", async () => {
    const c = make();
    const receipt = await c.helpDesk.addPrivateNote("T-1", "Checked authorization.");
    expect(receipt.committedAt).toBe("2026-11-30T12:00:00.000Z");
    expect(c.helpDesk.notes).toHaveLength(1);
  });

  it("creates and updates KB drafts", async () => {
    const c = make();
    const r = await c.knowledgeBase.createDraft({ title: "t", body: "b" });
    await c.knowledgeBase.updateDraft(r.externalId, { title: "t2", body: "b2" });
    expect(c.knowledgeBase.drafts.get(r.externalId)?.title).toBe("t2");
  });
});

describe("mock CRM lookup (app code only)", () => {
  it("finds companies by name or domain", async () => {
    const c = make();
    expect((await c.crm.findCompany({ tenantId: FIXTURE_TENANT }, "ALPHA.example"))?.id).toBe("co_alpha");
    expect(await c.crm.findCompany({ tenantId: FIXTURE_TENANT }, "nobody")).toBeNull();
  });
});
