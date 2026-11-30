/**
 * Composition root: the only place that chooses adapters (Stage 2 §2).
 * Everything else depends on Reader/Writer interfaces.
 */
import type { CallReader } from "@/connectors/calls/types";
import type { CrmLookup, CrmReader } from "@/connectors/crm/types";
import type { HelpDeskReader, HelpDeskWriter } from "@/connectors/helpdesk/types";
import type { KnowledgeBaseReader, KnowledgeBaseWriter } from "@/connectors/kb/types";
import type { ApplicationReader } from "@/connectors/application/types";
import { createMockConnectors } from "@/connectors/mock";
import { fixtures } from "@/seed/fixtures";
import type { MockDataset } from "@/seed/types";

export interface Readers {
  helpDesk: HelpDeskReader;
  knowledgeBase: KnowledgeBaseReader;
  crm: CrmReader;
  calls: CallReader;
  /** null until an application connector is configured (Phase 3). */
  application: ApplicationReader | null;
}

export interface Writers {
  helpDesk: HelpDeskWriter;
  knowledgeBase: KnowledgeBaseWriter;
}

export interface Wiring {
  readers: Readers;
  writers: Writers;
  crmLookup: CrmLookup;
}

/**
 * Only "mock" adapters exist so far. The demo dataset (Acme Field Ops) replaces the
 * test fixtures in Phase 0b; real adapters are added per design partner.
 */
export function createWiring(dataset: MockDataset = fixtures): Wiring {
  for (const key of ["HELPDESK_ADAPTER", "KB_ADAPTER", "CRM_ADAPTER", "CALLS_ADAPTER"]) {
    const v = process.env[key] ?? "mock";
    if (v !== "mock") throw new Error(`${key}=${v} is not available yet; only "mock" adapters exist.`);
  }
  const m = createMockConnectors(dataset);
  return {
    readers: { helpDesk: m.helpDesk, knowledgeBase: m.knowledgeBase, crm: m.crm, calls: m.calls, application: null },
    writers: { helpDesk: m.helpDesk, knowledgeBase: m.knowledgeBase },
    crmLookup: m.crm,
  };
}
