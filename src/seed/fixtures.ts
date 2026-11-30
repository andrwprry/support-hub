/**
 * Minimal fixtures for connector contract tests. Deliberately tiny and stable;
 * the demo seed (Acme Field Ops) lives in src/seed/acme and is built in Phase 0b.
 */
import { parseDataset, type MockDataset } from "./types";

export const FIXTURE_TENANT = "tenant_test";

export const fixtures: MockDataset = parseDataset({
  tenantId: FIXTURE_TENANT,
  accounts: [
    {
      company: { id: "co_alpha", name: "Alpha Co", domain: "alpha.example", appAccountId: "app_alpha" },
      owner: { name: "Sam Owner", role: "CSM" },
      lifecycle: "customer", plan: "Growth", health: "healthy", renewalDate: "2027-02-01",
      contacts: [{ name: "Ava Admin", email: "ava@alpha.example", title: "Ops Manager" }],
      deals: [{ id: "deal_a1", name: "Alpha renewal", stage: "negotiation", amount: 14400, currency: "USD", closeDate: "2027-01-15" }],
      notes: [{ id: "note_a1", author: "Sam Owner", body: "Promised a follow-up on calendar sync by Friday.", createdAt: "2026-11-20T15:00:00Z" }],
    },
    {
      company: { id: "co_beta", name: "Beta Ltd", domain: "beta.example", appAccountId: null },
      owner: null, lifecycle: "customer", plan: "Starter", health: "unknown",
      contacts: [], deals: [], notes: [],
    },
  ],
  tickets: [
    {
      id: "T-1", subject: "Calendar sync stopped working", status: "open", priority: "normal",
      requester: { name: "Ava Admin", email: "ava@alpha.example" }, companyId: "co_alpha",
      tags: ["integrations"], productArea: "Integrations",
      createdAt: "2026-11-28T09:00:00Z", updatedAt: "2026-11-28T09:30:00Z",
      messages: [
        { id: "m1", author: { name: "Ava Admin", kind: "customer" }, visibility: "public", body: "Our calendar sync stopped working yesterday.", createdAt: "2026-11-28T09:00:00Z" },
        { id: "m2", author: { name: "Lee Agent", kind: "staff" }, visibility: "internal", body: "Possibly the expired authorization issue again.", createdAt: "2026-11-28T09:30:00Z" },
      ],
    },
    {
      id: "T-2", subject: "Calendar sync not updating", status: "resolved", priority: "normal",
      requester: { name: "Other Person", email: "other@alpha.example" }, companyId: "co_alpha",
      tags: ["integrations"], createdAt: "2026-10-01T09:00:00Z", updatedAt: "2026-10-02T09:00:00Z",
      messages: [
        { id: "m3", author: { name: "Other Person", kind: "customer" }, visibility: "public", body: "Calendar sync is not updating.", createdAt: "2026-10-01T09:00:00Z" },
        { id: "m4", author: { name: "Lee Agent", kind: "staff" }, visibility: "internal", body: "Resolved: calendar authorization had expired; customer reconnected under Settings > Integrations.", createdAt: "2026-10-02T09:00:00Z" },
      ],
    },
    {
      id: "T-3", subject: "Calendar sync broken after password change", status: "resolved", priority: "high",
      requester: { name: "Bea Beta", email: "bea@beta.example" }, companyId: "co_beta",
      tags: ["integrations"], createdAt: "2026-09-01T09:00:00Z", updatedAt: "2026-09-02T09:00:00Z",
      messages: [
        { id: "m5", author: { name: "Bea Beta", kind: "customer" }, visibility: "public", body: "Calendar sync broke after I changed my password.", createdAt: "2026-09-01T09:00:00Z" },
        { id: "m6", author: { name: "Lee Agent", kind: "staff" }, visibility: "internal", body: "Resolved: reconnected calendar. Called Bea on +1 555 010 2233, email bea@beta.example.", createdAt: "2026-09-02T09:00:00Z" },
      ],
    },
  ],
  articles: [
    { id: "kb-1", title: "Connecting your calendar", url: "https://help.example/kb/connecting-calendar", visibility: "shareable", productArea: "Integrations", updatedAt: "2026-06-01T00:00:00Z", body: "Go to Settings > Integrations and choose Calendar. Authorization lasts 180 days." },
    { id: "kb-2", title: "Internal: escalation paths", url: "https://help.example/internal/escalation", visibility: "internal", updatedAt: "2026-05-01T00:00:00Z", body: "Escalate integration outages to the platform team." },
  ],
  calls: [
    {
      id: "call_a1", companyId: "co_alpha", title: "Alpha QBR", date: "2026-11-10T16:00:00Z",
      participants: [{ name: "Sam Owner", side: "staff" }, { name: "Ava Admin", side: "customer" }],
      summary: "Quarterly review.", actionItems: ["Sam to follow up on calendar sync"],
      transcript: [
        { speaker: "Ava Admin", side: "customer", text: "The calendar sync has been flaky for a month." },
        { speaker: "Sam Owner", side: "staff", text: "I will get you an answer on calendar sync by Friday." },
      ],
    },
    {
      id: "call_b1", companyId: "co_beta", title: "Beta onboarding", date: "2026-08-10T16:00:00Z",
      participants: [{ name: "Bea Beta", side: "customer" }], summary: "Onboarding.", actionItems: [],
      transcript: [{ speaker: "Bea Beta", side: "customer", text: "We rely on calendar sync heavily." }],
    },
  ],
});
