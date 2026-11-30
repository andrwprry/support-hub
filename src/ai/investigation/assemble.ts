/** Turns the model's output into the stored result. Everything trustworthy is computed here, not by the model. */
import type { Account, InvestigationResult, ModelInvestigationOutput, Ticket } from "@/domain";
import { InvestigationResult as ResultSchema } from "@/domain";
import type { TenantSettings } from "@/config/tenant";
import type { ToolCallRecord } from "@/log/calllog";
import type { SourceRegistry } from "@/scope/registry";
import { capConfidence, resolveFindings } from "@/guardrails/citations";
import { checkDraft } from "@/guardrails/draft";

export function assembleResult(i: {
  output: ModelInvestigationOutput;
  registry: SourceRegistry;
  ticket: Ticket;
  account: Account | null;
  toolRecords: ToolCallRecord[];
  otherAccounts: { name: string; domain: string }[];
  tenant: TenantSettings;
  simulated: boolean;
  applicationConnected: boolean;
}): InvestigationResult {
  const findings = resolveFindings(i.output.findings, i.registry);
  const sources = i.registry.all();
  const draftChecks = i.output.draft
    ? checkDraft({
        body: i.output.draft.body, reliesOn: i.output.draft.reliesOn, findings, account: i.account, otherAccounts: i.otherAccounts,
        requesterEmail: i.ticket.requester.email, ticketId: i.ticket.id,
        allowedLinkPrefixes: [i.tenant.helpCenterPublicPrefix, ...sources.filter((s) => s.visibility === "shareable" && s.url).map((s) => s.url!)],
        internalUrls: sources.filter((s) => s.visibility === "internal" && s.url).map((s) => s.url!),
      })
    : [];

  const { configurationFindings, findings: _f, confidence, ...rest } = i.output;
  return ResultSchema.parse({
    ...rest,
    findings,
    confidence: capConfidence(confidence, findings),
    configuration: {
      status: i.applicationConnected ? "connected" : "not_connected",
      statusReason: i.applicationConnected ? undefined : "No application connector is configured for this account.",
      findings: configurationFindings,
      unsupportedConcepts: [],
    },
    sourcesSearched: i.toolRecords.map((r) => ({
      tool: r.tool, connector: r.connector, query: r.query ?? undefined, resultCount: r.resultCount, calledAt: r.calledAt,
    })),
    draftChecks,
    context: {
      ticket: {
        id: i.ticket.id, subject: i.ticket.subject, status: i.ticket.status, priority: i.ticket.priority,
        requesterName: i.ticket.requester.name, createdAt: i.ticket.createdAt,
      },
      account: i.account,
    },
    simulated: i.simulated,
  });
}
