import type { Account } from "@/domain";

/** Acme Field Ops' customers. Deal amounts exist so the draft guardrail has real values to keep out. */
export const accounts: Account[] = [
  {
    company: { id: "co_northwind", name: "Northwind HVAC", domain: "northwindhvac.example", appAccountId: "nw-4471" },
    owner: { name: "Dana Ruiz", role: "CSM" },
    lifecycle: "customer", plan: "Scale", health: "healthy", renewalDate: "2027-02-01",
    contacts: [
      { name: "Lisa Grant", email: "lisa.grant@northwindhvac.example", title: "Operations Manager" },
      { name: "Mark Hollis", email: "mark.hollis@northwindhvac.example", title: "COO" },
      { name: "Dev Okafor", email: "dev.okafor@northwindhvac.example", title: "IT Administrator" },
    ],
    deals: [{ id: "deal_nw_renewal", name: "Northwind 2027 renewal", stage: "negotiation", amount: 86400, currency: "USD", closeDate: "2027-01-20" }],
    notes: [
      { id: "note_nw_1", author: "Dana Ruiz", createdAt: "2026-10-14T18:10:00Z", body: "QBR: Lisa has ~300 recurring maintenance jobs to update for new pricing. I told her bulk edit for recurring jobs is coming in Q1. (Need to confirm with product, roadmap only says planned.)" },
      { id: "note_nw_2", author: "Dana Ruiz", createdAt: "2026-11-18T17:30:00Z", body: "Renewal call with Mark. Wants to renew at current rate; asked for 5% discount for a 2-year term. Discussing internally." },
    ],
  },
  {
    company: { id: "co_brightline", name: "Brightline Plumbing", domain: "brightlineplumbing.example", appAccountId: "bl-2210" },
    owner: { name: "Marcus Lee", role: "CSM" },
    lifecycle: "customer", plan: "Growth", health: "at_risk", renewalDate: "2027-04-01",
    contacts: [
      { name: "Kevin Ortiz", email: "kevin@brightlineplumbing.example", title: "Office Manager" },
      { name: "Sara Vance", email: "sara@brightlineplumbing.example", title: "Owner" },
    ],
    deals: [{ id: "deal_bl_renewal", name: "Brightline 2027 renewal", stage: "at risk", amount: 14400, currency: "USD", closeDate: "2027-03-15" }],
    notes: [
      { id: "note_bl_1", author: "Marcus Lee", createdAt: "2026-11-21T20:00:00Z", body: "Escalation call re: LedgerLine sync (2nd incident). Promised Sara a one-month credit ($1,200) if LedgerLine sync isn't fixed by Dec 15. Account at risk." },
    ],
  },
  {
    company: { id: "co_summit", name: "Summit Electrical", domain: "summitelectrical.example", appAccountId: "sm-3089" },
    owner: { name: "Priya Shah", role: "Account Executive" },
    lifecycle: "customer", plan: "Scale", health: "healthy", renewalDate: "2027-06-30",
    contacts: [
      { name: "Tom Becker", email: "tom.becker@summitelectrical.example", title: "IT Manager" },
      { name: "Nina Alvarez", email: "nina.alvarez@summitelectrical.example", title: "Dispatch Lead" },
    ],
    deals: [{ id: "deal_sm_expansion", name: "Summit +20 seats", stage: "proposal", amount: 43200, currency: "USD", closeDate: "2027-01-31" }],
    notes: [
      { id: "note_sm_1", author: "Priya Shah", createdAt: "2026-11-05T19:00:00Z", body: "QBR with Tom. Intermittent SSO 'invalid assertion' errors. Ravi (platform eng) said on the call he'd look into the SAML errors. No ticket number given to customer." },
      { id: "note_sm_2", author: "Priya Shah", createdAt: "2026-10-01T16:00:00Z", body: "Set up custom 'Field Lead (Summit)' role during onboarding call, copied from Technician." },
    ],
  },
  {
    company: { id: "co_cedar", name: "Cedar & Stone Landscaping", domain: "cedarandstone.example", appAccountId: "cs-5120" },
    owner: null,
    lifecycle: "onboarding", plan: "Starter", health: "onboarding",
    contacts: [{ name: "Paul Reyes", email: "paul@cedarandstone.example", title: "Owner" }],
    deals: [{ id: "deal_cs_new", name: "Cedar & Stone Starter", stage: "closed won", amount: 3588, currency: "USD", closeDate: "2026-10-28" }],
    notes: [
      { id: "note_cs_1", author: "Jordan Kim", createdAt: "2026-11-03T21:00:00Z", body: "Onboarding call done. Promised a follow-up session on custom fields in December. Paul asked about offline photo uploads." },
    ],
  },
  {
    company: { id: "co_harbor", name: "Harbor Pest Control", domain: "harborpest.example", appAccountId: null },
    owner: { name: "Marcus Lee", role: "CSM" },
    lifecycle: "customer", plan: "Growth", health: "healthy", renewalDate: "2027-08-15",
    contacts: [{ name: "Grace Liu", email: "grace@harborpest.example", title: "Operations Director" }],
    deals: [{ id: "deal_hb_renewal", name: "Harbor 2027 renewal", stage: "not started", amount: 19200, currency: "USD", closeDate: "2027-08-01" }],
    notes: [
      { id: "note_hb_1", author: "Marcus Lee", createdAt: "2026-10-20T18:00:00Z", body: "Grace asked for clients to reschedule through the portal. Told her it's on our radar." },
    ],
  },
];
