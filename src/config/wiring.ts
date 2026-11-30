/**
 * Composition root: the only place that chooses adapters (Stage 2 §2).
 * Everything else depends on Reader/Writer interfaces.
 */
import type { CallReader } from "@/connectors/calls/types";
import type { CrmLookup, CrmReader } from "@/connectors/crm/types";
import type { HelpDeskLookup, HelpDeskReader, HelpDeskWriter } from "@/connectors/helpdesk/types";
import type { KnowledgeBaseReader, KnowledgeBaseWriter } from "@/connectors/kb/types";
import type { ApplicationReader } from "@/connectors/application/types";
import { createMockConnectors } from "@/connectors/mock";
import type { CreateMessage } from "@/ai/llm";
import { createScriptedModel } from "@/ai/scripted/model";
import { scriptLibrary } from "@/ai/scripted/scripts";
import { acmeDataset } from "@/seed/acme";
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
  helpDeskLookup: HelpDeskLookup;
}

/**
 * Only "mock" adapters exist so far, backed by the Acme Field Ops demo dataset.
 * Real adapters are added per design partner.
 */
export function createWiring(dataset: MockDataset = acmeDataset): Wiring {
  for (const key of ["HELPDESK_ADAPTER", "KB_ADAPTER", "CRM_ADAPTER", "CALLS_ADAPTER"]) {
    const v = process.env[key] ?? "mock";
    if (v !== "mock") throw new Error(`${key}=${v} is not available yet; only "mock" adapters exist.`);
  }
  const m = createMockConnectors(dataset);
  return {
    readers: { helpDesk: m.helpDesk, knowledgeBase: m.knowledgeBase, crm: m.crm, calls: m.calls, application: null },
    writers: { helpDesk: m.helpDesk, knowledgeBase: m.knowledgeBase },
    crmLookup: m.crm,
    helpDeskLookup: m.helpDesk,
  };
}

/**
 * Model provider. "mock" (default) plays back scripted investigations: no API key, no cost,
 * and the UI says the responses are simulated. "anthropic" is wired up when the API is connected,
 * together with refusal fallbacks and the secondary draft check.
 */
export function createModel(): { create: CreateMessage; simulated: boolean } {
  const provider = process.env.LLM_PROVIDER ?? "mock";
  if (provider === "mock") return { create: createScriptedModel(scriptLibrary), simulated: true };
  if (provider === "anthropic")
    throw new Error("LLM_PROVIDER=anthropic isn't wired up yet. It's added when the Anthropic API is connected; use LLM_PROVIDER=mock until then.");
  throw new Error(`Unknown LLM_PROVIDER "${provider}". Use "mock".`);
}
