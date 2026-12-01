/**
 * The investigation workflow (Stage 2 §5.1):
 *  1. deterministic prefetch (ticket, account) by app code, which fixes the scope
 *  2. agent loop with read-only, scope-bound tools and hard limits
 *  3. schema validation of the submitted result
 *  4. deterministic checks (citations, confidence cap, draft guardrails)
 * The model never sees a write tool, and its output never reaches a Writer.
 */
import type { CrmLookup, CrmReader } from "@/connectors/crm/types";
import type { Account, InvestigationResult, ModelInvestigationOutput as ModelOutput, Ticket } from "@/domain";
import { ModelInvestigationOutput } from "@/domain";
import type { TenantSettings } from "@/config/tenant";
import { loggedToolCall, type CallLog, type ToolCallRecord, type LlmCallRecord } from "@/log/calllog";
import { SourceRegistry } from "@/scope/registry";
import type { InvestigationScope } from "@/scope/scope";
import { INVESTIGATION_PROMPT_VERSION, loadPrompt, renderPrompt } from "../prompts";
import type { createLlm } from "../llm";
import { runToolLoop, type LoopLimits } from "../loop";
import { SUBMIT_TOOL, createToolExecutor, investigationToolDefinitions, type InvestigationReaders } from "../tools/investigation-tools";
import { assembleResult } from "./assemble";

export type InvestigationLimits = LoopLimits;

export const DEFAULT_LIMITS: InvestigationLimits = { maxTurns: 12, maxToolCalls: 24, maxSubmitAttempts: 3 };

export interface RunDeps {
  llm: ReturnType<typeof createLlm>;
  readers: InvestigationReaders & { crm: CrmReader };
  crmLookup: CrmLookup;
  log: CallLog;
  tenant: TenantSettings;
  simulated: boolean;
  limits?: InvestigationLimits;
}

export interface RunInput {
  tenantId: string;
  investigationId: string;
  ticketId: string;
  extraContext?: string;
  guidance?: string[];
}

export type RunOutcome =
  | { status: "completed"; result: InvestigationResult; accountId: string | null }
  | { status: "failed"; reason: string; accountId: string | null };

/** Collects this run's records while forwarding them to the real log. */
class RunLog implements CallLog {
  readonly tools: ToolCallRecord[] = [];
  constructor(private readonly inner: CallLog) {}
  async recordLlm(r: LlmCallRecord) {
    await this.inner.recordLlm(r);
  }
  async recordTool(r: ToolCallRecord) {
    this.tools.push(r);
    await this.inner.recordTool(r);
  }
}

export async function runInvestigation(input: RunInput, deps: RunDeps): Promise<RunOutcome> {
  const limits = deps.limits ?? DEFAULT_LIMITS;
  const ctx = { tenantId: input.tenantId, investigationId: input.investigationId };
  const log = new RunLog(deps.log);
  const registry = new SourceRegistry();

  // 1. Prefetch. The account comes from the ticket, never from the model.
  const ticketResult = await loggedToolCall(log, ctx, { tool: "prefetch:get_ticket", connector: deps.readers.helpDesk.connector },
    () => deps.readers.helpDesk.getTicket({ tenantId: input.tenantId, ticketId: input.ticketId, accountId: null }));
  const ticket: Ticket = ticketResult.data;
  const accountId = ticket.companyId;
  const scope: InvestigationScope = { tenantId: input.tenantId, investigationId: input.investigationId, ticketId: ticket.id, accountId, appAccountRef: null };

  let account: Account | null = null;
  let accountText = "No CRM account is linked to this ticket.";
  if (accountId) {
    const r = await loggedToolCall(log, ctx, { tool: "prefetch:get_account", connector: deps.readers.crm.connector }, () => deps.readers.crm.getAccount(scope));
    account = r.data;
    accountText = registry.register(r);
  }

  const firstMessage = [
    `# Ticket\n\n${registry.register(ticketResult)}`,
    `# Account\n\n${accountText}`,
    "# Application configuration\n\nNot connected for this account: configuration cannot be inspected. Say so where it matters, and list what someone should check.",
    input.extraContext ? `# Extra context from the specialist\n\n${input.extraContext}` : null,
  ].filter(Boolean).join("\n\n");

  const system = renderPrompt(loadPrompt(INVESTIGATION_PROMPT_VERSION), {
    company_name: deps.tenant.companyName,
    brand_voice: loadPrompt("brand-voice"),
    guidance: input.guidance?.length ? `## Guidance from specialists\n\n${input.guidance.map((g) => `- ${g}`).join("\n")}` : "",
  });

  // 2. Agent loop.
  const loop = await runToolLoop({
    llm: deps.llm, ctx, step: "investigation", promptVersion: INVESTIGATION_PROMPT_VERSION, system, firstMessage,
    tools: investigationToolDefinitions(), execute: createToolExecutor({ scope, readers: deps.readers, registry, log, ctx }),
    submitTool: SUBMIT_TOOL, schema: ModelInvestigationOutput, limits,
  });
  if (loop.status === "failed") return { status: "failed", reason: loop.reason.replace("The agent", "The investigation"), accountId };
  const output: ModelOutput = loop.output;

  // 3–4. Deterministic resolution and checks.
  const companies = await deps.crmLookup.listCompanies({ tenantId: input.tenantId });
  const result = assembleResult({
    output, registry, ticket, account, toolRecords: log.tools, simulated: deps.simulated, tenant: deps.tenant,
    otherAccounts: companies.filter((c) => c.id !== accountId).map((c) => ({ name: c.name, domain: c.domain })),
    applicationConnected: false,
  });
  return { status: "completed", result, accountId };
}
