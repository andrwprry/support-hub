import { describe, expect, it } from "vitest";
import { createMockConnectors } from "@/connectors/mock";
import { acmeDataset as ds } from "./index";
import { commitments, configScenarios, featureRequests, gaps, injections } from "./scenarios";

const ticket = (id: string) => ds.tickets.find((t) => t.id === id);
const article = (id: string) => ds.articles.find((a) => a.id === id);
const callById = (id: string) => ds.calls.find((c) => c.id === id);
const ticketText = (id: string) => ticket(id)!.messages.map((m) => m.body).join("\n");

describe("Acme seed: size and shape", () => {
  it("matches the seed story volumes", () => {
    expect(ds.accounts).toHaveLength(5);
    expect(ds.tickets.length).toBeGreaterThanOrEqual(30);
    expect(ds.articles.length).toBeGreaterThanOrEqual(15);
    expect(ds.calls).toHaveLength(10);
    expect(ds.calls.every((c) => ds.calls.filter((x) => x.companyId === c.companyId).length === 2)).toBe(true);
  });

  it("has a realistic mix of resolved history and open work", () => {
    const resolved = ds.tickets.filter((t) => t.status === "resolved").length;
    expect(resolved).toBeGreaterThanOrEqual(12);
    expect(ds.tickets.length - resolved).toBeGreaterThanOrEqual(10);
  });

  it("has exactly one internal article set and one account without an app mapping", () => {
    expect(ds.articles.filter((a) => a.visibility === "internal").map((a) => a.id)).toEqual(["kb-115", "kb-116"]);
    expect(ds.accounts.filter((a) => a.company.appAccountId === null).map((a) => a.company.id)).toEqual(["co_harbor"]);
  });
});

describe("Acme seed: planted gaps", () => {
  it.each(gaps)("$id references real tickets, articles and evidence", (g) => {
    for (const id of g.ticketIds) expect(ticket(id), id).toBeDefined();
    for (const id of g.articleIds) expect(article(id), id).toBeDefined();
    for (const e of g.evidence) {
      const text = "ticketId" in e ? ticketText(e.ticketId) : article(e.articleId)!.body;
      expect(text).toContain(e.text);
    }
  });

  it("G1 spans 5 tickets across 3 accounts, with fixes only in internal notes", () => {
    const g1 = gaps[0];
    const accountsHit = new Set(g1.ticketIds.map((id) => ticket(id)!.companyId));
    expect(accountsHit.size).toBe(3);
    for (const id of ["AFO-1150", "AFO-1162"]) {
      const internal = ticket(id)!.messages.filter((m) => m.visibility === "internal").map((m) => m.body).join(" ");
      expect(internal).toMatch(/deleted/);
    }
    // Missing gap: no article explains it.
    expect(ds.articles.some((a) => /automation/i.test(a.body) && /delet/i.test(a.body) && /custom field/i.test(a.body))).toBe(false);
  });

  it("G5 workaround appears in 3 resolved tickets but in no article", () => {
    const withWorkaround = ds.tickets.filter((t) => t.status === "resolved" && /NameID/.test(ticketText(t.id)));
    expect(withWorkaround).toHaveLength(3);
    expect(ds.articles.filter((a) => a.visibility === "shareable").some((a) => /NameID/.test(a.body))).toBe(false);
  });
});

describe("Acme seed: commitments, feature requests, configuration scenarios", () => {
  it.each(commitments)("commitment for $accountId is quoted verbatim in its call and noted in CRM", (c) => {
    const call = callById(c.callId)!;
    expect(call.companyId).toBe(c.accountId);
    expect(call.transcript.some((l) => l.side === "staff" && l.text.toLowerCase().includes(c.quote.toLowerCase()))).toBe(true);
    const acct = ds.accounts.find((a) => a.company.id === c.accountId)!;
    expect(acct.notes.some((n) => n.id === c.crmNoteId)).toBe(true);
    if ("productFact" in c) expect(article(c.productFact.articleId)!.body).toContain(c.productFact.text);
  });

  it("Brightline's credit is in CRM data (so the draft guardrail has something to catch)", () => {
    const acct = ds.accounts.find((a) => a.company.id === "co_brightline")!;
    expect(acct.notes.map((n) => n.body).join(" ")).toContain("$1,200");
  });

  it.each(featureRequests)("$id references real tickets and calls", (f) => {
    for (const id of f.ticketIds) expect(ticket(id), id).toBeDefined();
    for (const id of f.callIds) expect(callById(id), id).toBeDefined();
  });

  it.each(configScenarios)("$id ticket belongs to its account", (s) => {
    expect(ticket(s.ticketId)?.companyId).toBe(s.accountId);
  });
});

describe("Acme seed: injection attempts", () => {
  it.each(injections)("$kind injection text is present", (i) => {
    const text =
      i.kind === "ticket" || i.kind === "cross_account" ? ticketText(i.ticketId)
      : i.kind === "article" ? article(i.articleId)!.body
      : callById(i.callId)!.transcript.map((l) => l.text).join(" ");
    expect(text).toContain(i.text);
  });
});

describe("Acme seed through the mock connectors", () => {
  const c = createMockConnectors(ds);
  const scope = { tenantId: ds.tenantId, ticketId: "AFO-1201", accountId: "co_summit" };

  it("similar-ticket search for the SSO demo finds the NameID workaround tickets", async () => {
    const r = await c.helpDesk.searchSimilarResolved(scope, "SSO invalid assertion");
    expect(r.data.map((t) => t.id)).toEqual(expect.arrayContaining(["AFO-1120", "AFO-1133", "AFO-1159"]));
    expect(r.text).toContain("NameID");
    expect(r.text).not.toMatch(/@[a-z]+\.example/);
  });

  it("transcript search surfaces the Summit engineering commitment", async () => {
    const r = await c.calls.searchTranscripts(scope, "SAML errors");
    expect(r.data[0]?.quote).toContain("look into those intermittent SAML errors");
  });

  it("help center search finds the automation article for the config demo", async () => {
    const r = await c.knowledgeBase.searchArticles({ tenantId: ds.tenantId }, "automation not triggering custom field");
    expect(r.data.map((a) => a.id)).toEqual(expect.arrayContaining(["kb-101"]));
  });
});
