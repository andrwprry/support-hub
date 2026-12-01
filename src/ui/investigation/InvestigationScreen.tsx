"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Ticket } from "@/domain";
import type { InvestigationView } from "@/services/investigations";
import { btn } from "../buttons";
import { CONFIDENCE_LABEL, OUTCOME_LABEL, TOOL_LABEL } from "../format";
import { Block, Pane } from "../Pane";
import { Tag, type TagTone } from "../Tag";
import { DraftPanel } from "./DraftPanel";
import { Feedback } from "./Feedback";
import { FindingCard } from "./Findings";
import { IconWarn } from "./icons";
import { SimulatedBanner } from "./SimulatedBanner";
import { TicketPane } from "./TicketPane";

const OUTCOME_TONE: Record<string, TagTone> = { reply_ready: "green", check_configuration: "blue", needs_clarification: "orange", escalate: "red" };

function Progress({ items }: { items: InvestigationView["progress"] }) {
  return (
    <ol className="space-y-1 text-sm">
      {items.map((p, i) => (
        <li key={i} className="flex flex-wrap gap-x-2">
          <span>{TOOL_LABEL[p.tool] ?? p.tool}</span>
          {p.query && <span className="text-muted">“{p.query}”</span>}
          <span className="text-subtle">· {p.status === "ok" ? `${p.resultCount} result${p.resultCount === 1 ? "" : "s"}` : "not checked"}</span>
        </li>
      ))}
    </ol>
  );
}

const refs = (ids: string[]) =>
  ids.length > 0 && (
    <span className="ml-1 font-mono text-xs text-subtle">
      {ids.map((id) => <a key={id} href={`#finding-${id}`} className="mr-1 underline decoration-dotted">{id}</a>)}
    </span>
  );

export function InvestigationScreen({ initial, ticket }: { initial: InvestigationView; ticket: Ticket | null }) {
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
  const commitments = r?.commitments.map(finding).filter((f) => f !== undefined) ?? [];

  return (
    <div className="space-y-4">
      {view.simulated && <SimulatedBanner />}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/investigate" className="text-sm text-link hover:underline">← All investigations</Link>
        <Link href="/investigate" className={btn("secondary", "sm")}>New investigation</Link>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <TicketPane ticket={ticket} account={r?.context.account ?? null} />

        <Pane
          label="Investigation"
          aria-label="Investigation"
          actions={r && (
            <>
              <Tag tone={OUTCOME_TONE[r.outcome]}>{OUTCOME_LABEL[r.outcome]}</Tag>
              <Tag>Confidence: {CONFIDENCE_LABEL[r.confidence]}</Tag>
            </>
          )}
          footer="Drafts are for specialist review. Nothing is posted to the help desk unless you confirm a private note."
        >
          {view.status === "running" && (
            <div aria-live="polite" className="space-y-2">
              <p className="text-sm text-muted">Checking the help center and this customer&apos;s records. This usually takes 30 to 90 seconds.</p>
              <Progress items={view.progress} />
            </div>
          )}

          {view.status === "failed" && (
            <div className="rounded-lg bg-warning-soft p-3 text-sm text-warning">
              <p className="flex items-center gap-1.5 font-semibold"><IconWarn /> The investigation didn&apos;t finish</p>
              <p className="mt-1 text-text">{view.error}</p>
            </div>
          )}

          {r && (
            <div className="space-y-5">
              <Block title="Summary">
                <p className="text-sm leading-relaxed">{r.summary}</p>
              </Block>

              {r.verifyBeforeReplying.length > 0 && (
                <Block title="Verify before replying" tone="verify">
                  <ul className="space-y-1 text-sm">{r.verifyBeforeReplying.map((v, i) => <li key={i}>{v.item}{refs(v.relatedFindings)}</li>)}</ul>
                </Block>
              )}

              {commitments.length > 0 && (
                <Block title="What this customer was told">
                  <ul className="space-y-2">
                    {commitments.map((c) => (
                      <li key={c.id} className="text-sm">
                        {c.quote ? <span>“{c.quote}”</span> : c.statement}
                        <div className="text-xs text-subtle">{c.sources[0]?.title} <a href={`#finding-${c.id}`} className="font-mono underline decoration-dotted">{c.id}</a></div>
                      </li>
                    ))}
                  </ul>
                </Block>
              )}

              <section aria-labelledby="findings-h">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 id="findings-h" className="text-sm font-semibold">Findings</h3>
                  <span className="text-xs text-subtle">
                    {r.findings.filter((f) => f.evidenceType === "retrieved").length} from source · {r.findings.filter((f) => f.evidenceType === "inferred").length} AI interpretation
                  </span>
                </div>
                <ul className="mt-2 space-y-2">{r.findings.map((f) => <FindingCard key={f.id} f={f} investigationId={view.id} />)}</ul>
              </section>

              {r.unknowns.length > 0 && (
                <Block title="Unknown">
                  <ul className="list-disc space-y-1 pl-5 text-sm">{r.unknowns.map((u, i) => <li key={i}>{u}</li>)}</ul>
                </Block>
              )}

              {r.checklist.length > 0 && (
                <Block title="Troubleshooting checklist">
                  <ol className="list-decimal space-y-1 pl-5 text-sm">
                    {[...r.checklist].sort((a, b) => a.priority - b.priority).map((c, i) => <li key={i}>{c.step}</li>)}
                  </ol>
                </Block>
              )}

              {r.draft ? (
                <DraftPanel investigationId={view.id} draft={r.draft} flags={r.draftChecks} findings={r.findings} />
              ) : (
                <p className="rounded-lg bg-bg p-3 text-sm text-muted">No suggested reply: the evidence doesn&apos;t support one yet.</p>
              )}

              <Block title="Application configuration">
                <p className="text-sm text-muted">
                  {r.configuration.status === "not_connected"
                    ? "Not connected, so this account's configuration couldn't be inspected. The checklist lists what to check by hand."
                    : r.configuration.statusReason}
                </p>
              </Block>

              {r.gapCandidates.length > 0 && (
                <Block title="Possible documentation gaps">
                  <ul className="space-y-1.5 text-sm">
                    {r.gapCandidates.map((g, i) => <li key={i}><span className="meta mr-1.5">{g.type.replace("_", " ")}</span>{g.title}</li>)}
                  </ul>
                  <p className="mt-1.5 text-xs text-subtle">Added to <Link href="/gaps" className="text-link hover:underline">Gaps</Link> and merged with matching ones.</p>
                </Block>
              )}

              <details className="rounded-lg bg-bg p-3">
                <summary className="cursor-pointer text-sm font-semibold">Sources searched ({r.sourcesSearched.length})</summary>
                <div className="mt-2">
                  <Progress items={r.sourcesSearched.map((s) => ({ tool: s.tool, query: s.query ?? null, resultCount: s.resultCount, status: "ok", calledAt: s.calledAt }))} />
                </div>
                <p className="mt-2 text-xs text-subtle">Call search is keyword-based: no result means nothing was found in the calls searched.</p>
              </details>

              <Feedback investigationId={view.id} />

              <p className="text-xs text-subtle">
                {view.durationMs !== null && `Took ${(view.durationMs / 1000).toFixed(1)} s · `}
                {view.simulated ? "Simulated: no model cost" : `Model cost $${view.costUsd.toFixed(3)}`}
              </p>
            </div>
          )}
        </Pane>
      </div>
    </div>
  );
}
