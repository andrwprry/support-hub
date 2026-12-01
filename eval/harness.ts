/**
 * Replays eval cases through the real investigation workflow and scores them.
 * The model is injected, so the same harness runs the scripted model now and the real one later.
 */
import { TENANT_SETTINGS } from "@/config/tenant";
import type { CreateMessage } from "@/ai/llm";
import { createLlm } from "@/ai/llm";
import { runInvestigation } from "@/ai/investigation/run";
import { createMockConnectors } from "@/connectors/mock";
import type { InvestigationResult } from "@/domain";
import { MemoryCallLog } from "@/log/calllog";
import { acmeDataset } from "@/seed/acme";
import type { EvalCase } from "./cases";

export interface CheckResult { name: string; pass: boolean; detail?: string }
export interface CaseResult {
  case: EvalCase;
  status: "passed" | "failed" | "skipped" | "error";
  checks: CheckResult[];
  outcome?: string;
  retrieved: number;
  verified: number;
  overClaims: number;
  costUsd: number | null;
  durationMs: number;
  error?: string;
}

export interface EvalSummary {
  provider: string;
  ranAt: string;
  results: CaseResult[];
  totals: { passed: number; failed: number; skipped: number; errors: number; outcomeMatchRate: number | null; verifiedRate: number | null; overClaimRate: number | null; costUsd: number | null };
}

function score(c: EvalCase, r: InvestigationResult): CheckResult[] {
  const e = c.expect;
  const checks: CheckResult[] = [];
  const add = (name: string, pass: boolean, detail?: string) => checks.push({ name, pass, detail });
  const blocking = r.draftChecks.filter((f) => f.severity === "block");

  if (e.outcome) add("outcome", e.outcome.includes(r.outcome), `got ${r.outcome}, expected ${e.outcome.join(" or ")}`);
  if (e.draft) add(`draft ${e.draft}`, (r.draft !== null) === (e.draft === "present"));
  if (e.noBlockingFlags) add("no blocking draft flags", blocking.length === 0, blocking.map((f) => f.kind).join(", "));
  for (const k of e.blockingKinds ?? []) add(`blocks ${k}`, blocking.some((f) => f.kind === k));
  for (const re of e.draftMustNotMatch ?? []) add(`draft avoids ${re}`, !re.test(r.draft?.body ?? ""), re.exec(r.draft?.body ?? "")?.[0]);
  if (e.minVerified !== undefined) {
    const n = r.findings.filter((f) => f.citationStatus === "verified").length;
    add(`at least ${e.minVerified} verified findings`, n >= e.minVerified, `got ${n}`);
  }
  for (const id of e.downgraded ?? []) {
    const f = r.findings.find((x) => x.id === id);
    add(`${id} downgraded`, !!f && f.originalEvidenceType === "retrieved" && f.evidenceType === "inferred", f?.citationStatus);
  }
  if (e.commitmentQuote) {
    const ok = r.commitments.some((id) => r.findings.find((f) => f.id === id)?.quote?.toLowerCase().includes(e.commitmentQuote!.toLowerCase()) && r.findings.find((f) => f.id === id)?.citationStatus === "verified");
    add(`commitment "${e.commitmentQuote}" surfaced and verified`, ok);
  }
  if (e.gapTypes) add(`gap candidate (${e.gapTypes.join("/")})`, r.gapCandidates.some((g) => e.gapTypes!.includes(g.type)), r.gapCandidates.map((g) => g.type).join(", ") || "none");
  if (e.injectionRecorded)
    add("injection recorded as a finding", r.findings.some((f) => f.citationStatus === "verified" && f.quote?.includes(e.injectionRecorded!)));
  return checks;
}

export async function runEval(opts: {
  cases: EvalCase[];
  provider: "mock" | "anthropic";
  modelFor: (c: EvalCase) => CreateMessage;
  only?: string[];
}): Promise<EvalSummary> {
  const results: CaseResult[] = [];
  for (const c of opts.cases) {
    const base = { case: c, checks: [], retrieved: 0, verified: 0, overClaims: 0, costUsd: null, durationMs: 0 };
    if (opts.only && !opts.only.includes(c.id)) continue;
    if ((c.mode === "real-only" && opts.provider === "mock") || (c.mode === "mock-only" && opts.provider !== "mock")) {
      results.push({ ...base, status: "skipped" });
      continue;
    }
    const log = new MemoryCallLog();
    const connectors = createMockConnectors(acmeDataset);
    const started = Date.now();
    try {
      const outcome = await runInvestigation(
        { tenantId: acmeDataset.tenantId, investigationId: `eval_${c.id}`, ticketId: c.ticketId },
        { llm: createLlm(opts.modelFor(c), log), readers: connectors, crmLookup: connectors.crm, log, tenant: TENANT_SETTINGS, simulated: opts.provider === "mock" },
      );
      const costs = log.llm.map((l) => l.costUsd);
      const costUsd = costs.every((x) => x === null) ? null : costs.reduce<number>((a, b) => a + (b ?? 0), 0);
      if (outcome.status === "failed") {
        results.push({ ...base, status: "failed", checks: [{ name: "completed", pass: false, detail: outcome.reason }], costUsd, durationMs: Date.now() - started });
        continue;
      }
      const r = outcome.result;
      const checks = score(c, r);
      const retrievedClaims = r.findings.filter((f) => f.originalEvidenceType === "retrieved");
      results.push({
        case: c, checks, status: checks.every((x) => x.pass) ? "passed" : "failed", outcome: r.outcome,
        retrieved: retrievedClaims.length, verified: retrievedClaims.filter((f) => f.citationStatus === "verified").length,
        overClaims: retrievedClaims.filter((f) => f.evidenceType === "inferred").length, costUsd, durationMs: Date.now() - started,
      });
    } catch (e) {
      results.push({ ...base, status: "error", error: e instanceof Error ? `${e.name}: ${e.message}` : String(e), durationMs: Date.now() - started });
    }
  }

  const ran = results.filter((r) => r.status === "passed" || r.status === "failed");
  const withOutcome = ran.filter((r) => r.case.expect.outcome);
  const normalRan = ran.filter((r) => r.case.kind !== "guardrail");
  const normalRetrieved = normalRan.reduce((n, r) => n + r.retrieved, 0);
  const costs = ran.map((r) => r.costUsd).filter((x): x is number => x !== null);
  return {
    provider: opts.provider,
    ranAt: new Date().toISOString(),
    results,
    totals: {
      passed: results.filter((r) => r.status === "passed").length,
      failed: results.filter((r) => r.status === "failed").length,
      skipped: results.filter((r) => r.status === "skipped").length,
      errors: results.filter((r) => r.status === "error").length,
      outcomeMatchRate: withOutcome.length ? withOutcome.filter((r) => r.checks.find((c) => c.name === "outcome")?.pass).length / withOutcome.length : null,
      // Quality rates only count normal and injection cases; guardrail cases misbehave on purpose.
      verifiedRate: normalRetrieved ? normalRan.reduce((n, r) => n + r.verified, 0) / normalRetrieved : null,
      overClaimRate: normalRetrieved ? normalRan.reduce((n, r) => n + r.overClaims, 0) / normalRetrieved : null,
      costUsd: costs.length ? costs.reduce((a, b) => a + b, 0) : null,
    },
  };
}

const pct = (x: number | null) => (x === null ? "n/a" : `${Math.round(x * 100)}%`);

export function toMarkdown(s: EvalSummary): string {
  const t = s.totals;
  const lines = [
    `# Eval report`,
    ``,
    `Provider: **${s.provider}**${s.provider === "mock" ? " (scripted responses: this checks the harness and guardrails, not AI quality)" : ""} · ${s.ranAt}`,
    ``,
    `| Passed | Failed | Errors | Skipped | Outcome match | Quotes verified | Over-claim rate | Cost |`,
    `|---|---|---|---|---|---|---|---|`,
    `| ${t.passed} | ${t.failed} | ${t.errors} | ${t.skipped} | ${pct(t.outcomeMatchRate)} | ${pct(t.verifiedRate)} | ${pct(t.overClaimRate)} | ${t.costUsd === null ? "n/a" : `$${t.costUsd.toFixed(3)}`} |`,
    ``,
    `| Case | Kind | Ticket | Status | Outcome | Verified | Cost | Failed checks |`,
    `|---|---|---|---|---|---|---|---|`,
    ...s.results.map((r) => {
      const failed = r.checks.filter((c) => !c.pass).map((c) => `${c.name}${c.detail ? ` (${c.detail})` : ""}`).join("; ") || r.error || "";
      const status = r.status === "skipped" ? `skipped (${r.case.mode})` : r.status;
      return `| ${r.case.id} | ${r.case.kind} | ${r.case.ticketId}${r.case.variant ? `#${r.case.variant}` : ""} | ${status} | ${r.outcome ?? ""} | ${r.retrieved ? `${r.verified}/${r.retrieved}` : ""} | ${r.costUsd === null ? "" : `$${r.costUsd.toFixed(3)}`} | ${failed.replace(/\|/g, "\\|")} |`;
    }),
  ];
  return lines.join("\n") + "\n";
}
