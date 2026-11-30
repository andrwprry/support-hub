/**
 * The investigation workflow (Stage 2 §5.1):
 *  1. deterministic prefetch (ticket, account) by app code, which fixes the scope
 *  2. agent loop with read-only, scope-bound tools and hard limits
 *  3. schema validation of the submitted result
 *  4. deterministic checks (citations, confidence cap, draft guardrails)
 * The model never sees a write tool, and its output never reaches a Writer.
 */
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { CrmLookup, CrmReader } from "@/connectors/crm/types";
import type { Account, InvestigationResult, ModelInvestigationOutput as ModelOutput, Ticket } from "@/domain";
import { ModelInvestigationOutput } from "@/domain";
import type { TenantSettings } from "@/config/tenant";
import { loggedToolCall, type CallLog, type ToolCallRecord, type LlmCallRecord } from "@/log/calllog";
import { SourceRegistry } from "@/scope/registry";
import type { InvestigationScope } from "@/scope/scope";
import { INVESTIGATION_PROMPT_VERSION, loadPrompt, renderPrompt } from "../prompts";
import type { createLlm } from "../llm";
import { SUBMIT_TOOL, createToolExecutor, investigationToolDefinitions, type InvestigationReaders } from "../tools/investigation-tools";
import { assembleResult } from "./assemble";

export interface InvestigationLimits {
  maxTurns: number;
  maxToolCalls: number;
  maxSubmitAttempts: number;
}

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
  const tools = investigationToolDefinitions();
  const execute = createToolExecutor({ scope, readers: deps.readers, registry, log, ctx });
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: firstMessage }];
  let output: ModelOutput | null = null;
  let toolCalls = 0;
  let submitAttempts = 0;
  let nudged = false;

  for (let turn = 0; turn < limits.maxTurns && !output; turn++) {
    const res = await deps.llm({ ctx, step: "investigation", promptVersion: INVESTIGATION_PROMPT_VERSION, params: { system, messages, tools } });
    if (res.stop_reason === "refusal") return { status: "failed", reason: "The model declined this request.", accountId };
    messages.push({ role: "assistant", content: res.content });

    const uses = res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
    if (uses.length === 0) {
      if (nudged) return { status: "failed", reason: "The model stopped without submitting a result.", accountId };
      nudged = true;
      messages.push({ role: "user", content: `Call ${SUBMIT_TOOL} with your result.` });
      continue;
    }

    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const use of uses) {
      if (use.name === SUBMIT_TOOL) {
        submitAttempts++;
        const parsed = ModelInvestigationOutput.safeParse(use.input);
        if (parsed.success) {
          output = parsed.data;
          results.push({ type: "tool_result", tool_use_id: use.id, content: "Received." });
        } else {
          results.push({ type: "tool_result", tool_use_id: use.id, is_error: true, content: `The result didn't validate. Fix these and submit again:\n${z.prettifyError(parsed.error)}` });
          if (submitAttempts >= limits.maxSubmitAttempts) return { status: "failed", reason: "The submitted result didn't validate after several attempts.", accountId };
        }
        continue;
      }
      if (++toolCalls > limits.maxToolCalls) {
        results.push({ type: "tool_result", tool_use_id: use.id, is_error: true, content: `Tool budget reached. Submit your result now with ${SUBMIT_TOOL}.` });
        continue;
      }
      const r = await execute(use.name, use.input);
      results.push({ type: "tool_result", tool_use_id: use.id, content: r.content, ...(r.isError ? { is_error: true } : {}) });
    }
    if (!output) messages.push({ role: "user", content: results });
  }

  if (!output) return { status: "failed", reason: "The investigation hit its turn limit before submitting.", accountId };

  // 3–4. Deterministic resolution and checks.
  const companies = await deps.crmLookup.listCompanies({ tenantId: input.tenantId });
  const result = assembleResult({
    output, registry, ticket, account, toolRecords: log.tools, simulated: deps.simulated, tenant: deps.tenant,
    otherAccounts: companies.filter((c) => c.id !== accountId).map((c) => ({ name: c.name, domain: c.domain })),
    applicationConnected: false,
  });
  return { status: "completed", result, accountId };
}
