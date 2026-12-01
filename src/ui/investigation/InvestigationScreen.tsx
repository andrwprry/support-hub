"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { InvestigationView } from "@/services/investigations";
import { OUTCOME_LABEL, TOOL_LABEL, relativeTime } from "../format";
import { AccountRail } from "./AccountRail";
import { DraftPanel } from "./DraftPanel";
import { Feedback } from "./Feedback";
import { FindingCard } from "./Findings";
import { IconWarn } from "./icons";
import { SimulatedBanner } from "./SimulatedBanner";

function Progress({ items }: { items: InvestigationView["progress"] }) {
  return (
    <ol className="space-y-1 text-sm">
      {items.map((p, i) => (
        <li key={i} className="flex flex-wrap gap-x-2">
          <span>{TOOL_LABEL[p.tool] ?? p.tool}</span>
          {p.query && <span className="text-muted">“{p.query}”</span>}
          <span className="text-muted">· {p.status === "ok" ? `${p.resultCount} result${p.resultCount === 1 ? "" : "s"}` : "failed"}</span>
        </li>
      ))}
    </ol>
  );
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function InvestigationScreen({ initial }: { initial: InvestigationView }) {
  const [view, setView] = useState(initial);

  useEffect(() => {
    if (view.status !== "running") return;
    const t = setTimeout(async () => {
      const res = await fetch(`/api/investigations/${view.id}`, { cache: "no-store" });
      if (res.ok) setView(await res.json());
    }, 800);
    return () => clearTimeout(t);
  }, [view]);

  const r = view.result;
  const finding = (id: string) => r?.findings.find((f) => f.id === id);

  return (
    <div className="space-y-4">
      {view.simulated && <SimulatedBanner />}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/investigate" className="text-xs text-muted hover:text-text">← Investigations</Link>
          <h1 className="mt-1 text-lg font-semibold">
            {view.ticketId}
            {r && <span className="font-normal">: {r.context.ticket.subject}</span>}
          </h1>
          {r && (
            <p className="text-sm text-muted">
              {r.context.ticket.requesterName}
              {r.context.account && ` · ${r.context.account.company.name}`} · opened {relativeTime(r.context.ticket.createdAt)}
            </p>
          )}
        </div>
        {r && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="rounded-md bg-accent px-2.5 py-1 font-medium text-accent-text">{OUTCOME_LABEL[r.outcome]}</span>
            <span className="rounded-md border border-border px-2.5 py-1">{capitalize(r.confidence)} confidence</span>
          </div>
        )}
      </div>

      {view.status === "running" && (
        <section className="rounded-lg border border-border bg-surface p-4" aria-live="polite">
          <h2 className="font-semibold">Investigating…</h2>
          <div className="mt-2">
            <Progress items={view.progress} />
          </div>
        </section>
      )}

      {view.status === "failed" && (
        <section className="rounded-lg border border-warning bg-surface p-4">
          <h2 className="flex items-center gap-1.5 font-semibold text-warning">
            <IconWarn /> Investigation failed
          </h2>
          <p className="mt-1 text-sm">{view.error}</p>
        </section>
      )}

      {r && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-4">
            <section className="rounded-lg border border-border bg-surface p-4">
              <h2 className="font-semibold">Summary</h2>
              <p className="mt-1.5 text-sm leading-relaxed">{r.summary}</p>
            </section>

            {r.verifyBeforeReplying.length > 0 && (
              <section className="rounded-lg border border-inferred bg-surface p-4">
                <h2 className="font-semibold">Verify before replying</h2>
                <ul className="mt-2 space-y-1.5 text-sm">
                  {r.verifyBeforeReplying.map((v, i) => (
                    <li key={i}>
                      {v.item}
                      {v.relatedFindings.length > 0 && (
                        <span className="ml-1 font-mono text-xs text-muted">
                          {v.relatedFindings.map((id) => (
                            <a key={id} href={`#finding-${id}`} className="mr-1 underline decoration-dotted">{id}</a>
                          ))}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section aria-labelledby="findings-h">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="findings-h" className="font-semibold">Findings</h2>
                <span className="text-xs text-muted">
                  {r.findings.filter((f) => f.evidenceType === "retrieved").length} from source ·{" "}
                  {r.findings.filter((f) => f.evidenceType === "inferred").length} AI interpretation
                </span>
              </div>
              <ul className="mt-2 space-y-2">
                {r.findings.map((f) => (
                  <FindingCard key={f.id} f={f} investigationId={view.id} />
                ))}
              </ul>
            </section>

            {r.unknowns.length > 0 && (
              <section className="rounded-lg border border-border bg-surface p-4">
                <h2 className="font-semibold">Unknown</h2>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
                  {r.unknowns.map((u, i) => (
                    <li key={i}>{u}</li>
                  ))}
                </ul>
              </section>
            )}

            {r.checklist.length > 0 && (
              <section className="rounded-lg border border-border bg-surface p-4">
                <h2 className="font-semibold">Troubleshooting checklist</h2>
                <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
                  {[...r.checklist]
                    .sort((a, b) => a.priority - b.priority)
                    .map((c, i) => (
                      <li key={i}>{c.step}</li>
                    ))}
                </ol>
              </section>
            )}

            {r.draft ? (
              <DraftPanel investigationId={view.id} draft={r.draft} flags={r.draftChecks} findings={r.findings} />
            ) : (
              <section className="rounded-lg border border-border bg-surface p-4 text-sm text-muted">
                No customer draft: the evidence doesn&apos;t support a reply yet.
              </section>
            )}

            <section className="rounded-lg border border-border bg-surface p-4">
              <h2 className="font-semibold">Application configuration</h2>
              <p className="mt-1 text-sm text-muted">
                {r.configuration.status === "not_connected"
                  ? "Not connected: this account's configuration couldn't be inspected. The checklist lists what to check by hand."
                  : r.configuration.statusReason}
              </p>
            </section>

            <Feedback investigationId={view.id} />

            <details className="rounded-lg border border-border bg-surface p-4">
              <summary className="cursor-pointer font-semibold">Sources searched ({r.sourcesSearched.length})</summary>
              <div className="mt-2">
                <Progress
                  items={r.sourcesSearched.map((s) => ({ tool: s.tool, query: s.query ?? null, resultCount: s.resultCount, status: "ok", calledAt: s.calledAt }))}
                />
              </div>
              <p className="mt-2 text-xs text-muted">Call search is keyword-based: no result means nothing was found in the calls searched.</p>
            </details>
          </div>

          <div className="space-y-4">
            <AccountRail account={r.context.account} commitments={r.commitments.map(finding).filter((f) => f !== undefined)} />
            {r.gapCandidates.length > 0 && (
              <section className="rounded-lg border border-border bg-surface p-4">
                <h2 className="text-sm font-semibold">Possible documentation gaps</h2>
                <ul className="mt-2 space-y-2 text-sm">
                  {r.gapCandidates.map((g, i) => (
                    <li key={i}>
                      <span className="text-xs uppercase text-muted">{g.type.replace("_", " ")}</span>
                      <div>{g.title}</div>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs text-muted">Added to the <Link href="/gaps" className="underline decoration-dotted">gap dashboard</Link>, merged with matching gaps.</p>
              </section>
            )}
            <p className="text-xs text-muted">
              {view.durationMs !== null && `Took ${(view.durationMs / 1000).toFixed(1)} s · `}
              {view.simulated ? "Simulated: no model cost" : `Model cost $${view.costUsd.toFixed(3)}`}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
