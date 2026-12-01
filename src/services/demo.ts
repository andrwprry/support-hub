/**
 * Demo history: the gaps an imagined earlier period of investigations would have found,
 * taken from the Acme scenario manifest. Links are marked origin "history" and the UI says so.
 * Idempotent. Only meaningful for the Acme demo dataset.
 */
import { and, eq } from "drizzle-orm";
import { DEV_TENANT_ID } from "@/config/app";
import type { GapCandidate, Severity } from "@/domain";
import { gapLinks } from "@/db/schema";
import { acmeDataset, acmeScenarios } from "@/seed/acme";
import { captureCandidate } from "./gaps";
import { runtime } from "./runtime";

const SEVERITY: Record<string, Severity> = { G1: "high", G2: "high", G3: "medium", G4: "medium", G5: "medium", FR1: "medium", FR2: "low", FR3: "low" };
const AREA: Record<string, string> = {
  G1: "Automations", G2: "Integrations", G3: "Roles & Permissions", G4: "Scheduling & Dispatch", G5: "SSO",
  FR1: "Scheduling & Dispatch", FR2: "Customer Portal", FR3: "Mobile App",
};
const NOTES: Record<string, string> = {
  G1: "Automations silently stop matching when a custom field in their conditions is deleted. The fix exists only in internal notes.",
  G2: "Since September, LedgerLine connections must be re-authorized every 180 days. The setup article still says never.",
  G3: "Two articles disagree on whether technicians can edit prices on mobile; specialists have given both answers.",
  G4: "The setup article recommends Auto-assign v1, deprecated in October because it ignores shifts and time off.",
  G5: "Setting NameID format to Email Address fixes 'invalid assertion'. It appears in three resolved tickets but no article.",
  FR1: "Customers with many recurring series want to change them all at once.",
  FR2: "End clients want to move their own visits in the Customer Portal.",
  FR3: "Crews working without signal want to queue photo uploads.",
};

export function seedDemoHistory(): { created: boolean; links: number } {
  const { db } = runtime();
  const existing = db.select({ id: gapLinks.id }).from(gapLinks).where(and(eq(gapLinks.tenantId, DEV_TENANT_ID), eq(gapLinks.origin, "history"))).limit(1).get();
  if (existing) return { created: false, links: 0 };
  const ticket = (id: string) => acmeDataset.tickets.find((t) => t.id === id)!;
  let links = 0;
  const items: { key: string; candidate: GapCandidate; ticketIds: readonly string[] }[] = [
    ...acmeScenarios.gaps.map((g) => ({ key: g.id, ticketIds: g.ticketIds, candidate: { type: g.type, title: g.title, notes: NOTES[g.id]!, productArea: AREA[g.id], relatedArticleIds: [...g.articleIds], severity: SEVERITY[g.id]! } })),
    ...acmeScenarios.featureRequests.filter((f) => f.ticketIds.length).map((f) => ({ key: f.id, ticketIds: f.ticketIds, candidate: { type: "product_gap" as const, title: f.title, notes: NOTES[f.id]!, productArea: AREA[f.id], relatedArticleIds: [], severity: SEVERITY[f.id]! } })),
  ];
  for (const item of items)
    for (const id of item.ticketIds) {
      const t = ticket(id);
      // Only tickets updated before the demo "now" count as history.
      captureCandidate(item.candidate, { ticketId: t.id, ticketSubject: t.subject, accountId: t.companyId, origin: "history" }, t.updatedAt);
      links++;
    }
  return { created: true, links };
}
