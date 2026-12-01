"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { ArticleClaim, BlockKind } from "@/domain";
import type { DraftView } from "@/services/articles";
import { TOOL_LABEL, relativeTime } from "../format";
import { EvidenceLabel } from "../investigation/Findings";
import { IconWarn } from "../investigation/icons";
import { SimulatedBanner } from "../investigation/SimulatedBanner";
import { MarkdownPreview } from "./MarkdownPreview";
import { Tag } from "../Tag";

const KIND_LABEL: Record<BlockKind, string> = { heading: "Heading", paragraph: "Text", step: "Step", note: "Note" };
const FLAG_TEXT = {
  unsupported: "No source supports this claim. Remove it, or keep it if you know it's correct.",
  customer_only_support: "Only a customer's words support this. Customer descriptions aren't evidence for public documentation.",
} as const;
const STATUS_LABEL = { drafting: "Drafting…", failed: "Failed", draft: "Draft: in review", approved: "Approved", published: "Sent to help center" } as const;

async function post<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "Something went wrong.");
  return json as T;
}

function ClaimRow({ c, kind, editable, onChange }: { c: ArticleClaim; kind: BlockKind; editable: boolean; onChange: (change: { removed?: boolean; acknowledged?: boolean }) => void }) {
  const flagged = c.flags.length > 0;
  return (
    <li className={`rounded-md border p-3 ${flagged && !c.removed && !c.acknowledged ? "border-warning" : c.evidenceType === "inferred" ? "border-dashed border-border" : "border-border"} ${c.removed ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs text-muted">{c.id}</span>
        <span className="text-xs uppercase tracking-wide text-muted">{KIND_LABEL[kind]}</span>
        {kind !== "heading" && <EvidenceLabel type={c.evidenceType} />}
        {c.removed && <span className="text-xs text-muted">Removed</span>}
        {c.acknowledged && !c.removed && <span className="text-xs text-muted">Kept by reviewer</span>}
      </div>
      <p className={`mt-1.5 text-sm ${c.removed ? "line-through" : ""} ${kind === "heading" ? "font-semibold" : ""}`}>{c.text}</p>
      {c.quote && c.evidenceType === "retrieved" && <blockquote className="mt-2 border-l-2 border-retrieved pl-3 text-sm text-muted">“{c.quote}”</blockquote>}
      {c.citationStatus === "quote_not_found" && <p className="mt-1 text-xs text-warning">The quote wasn&apos;t found in the cited source.</p>}
      {c.citationStatus === "source_not_fetched" && <p className="mt-1 text-xs text-warning">A cited source wasn&apos;t retrieved while drafting.</p>}
      {c.sources.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {c.sources.map((s) => (
            <span key={s.id} className="max-w-full truncate rounded border border-border px-2 py-0.5 text-xs">
              {s.title} <span className="text-muted">· {s.authoredBy === "customer" ? "customer" : s.kind === "internal_note" ? "internal note" : s.kind.replace("_", " ")}</span>
            </span>
          ))}
        </div>
      )}
      {c.flags.map((f) => (
        <p key={f} className="mt-2 flex items-start gap-1.5 text-xs text-warning"><IconWarn /> {FLAG_TEXT[f]}</p>
      ))}
      {editable && (
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" onClick={() => onChange({ removed: !c.removed })} className="inline-flex h-6 items-center whitespace-nowrap rounded-md bg-hover px-2 text-xs font-semibold text-text shadow-[inset_0_0_0_1px_var(--gray-30)] hover:bg-border-subtle">
            {c.removed ? "Restore" : "Remove"}
          </button>
          {flagged && !c.removed && (
            <button type="button" onClick={() => onChange({ acknowledged: !c.acknowledged })} className="inline-flex h-6 items-center whitespace-nowrap rounded-md bg-hover px-2 text-xs font-semibold text-text shadow-[inset_0_0_0_1px_var(--gray-30)] hover:bg-border-subtle">
              {c.acknowledged ? "Undo keep" : "Keep it"}
            </button>
          )}
        </div>
      )}
    </li>
  );
}

type Publish =
  | { step: "idle" }
  | { step: "preview"; preview: { id: string; destination: string; content: { body: string } }; markAddressed: boolean; busy: boolean }
  | { step: "done"; destination: string; committedAt: string };

export function ArticleReview({ initial }: { initial: DraftView }) {
  const [view, setView] = useState(initial);
  const [tab, setTab] = useState<"claims" | "preview" | "changes">("claims");
  const [error, setError] = useState<string | null>(null);
  const [publish, setPublish] = useState<Publish>({ step: "idle" });

  useEffect(() => {
    if (view.status !== "drafting") return;
    const t = setTimeout(async () => {
      const res = await fetch(`/api/articles/${view.id}`, { cache: "no-store" });
      if (res.ok) setView(await res.json());
    }, 800);
    return () => clearTimeout(t);
  }, [view]);

  const run = async (fn: () => Promise<DraftView | void>) => {
    setError(null);
    try {
      const v = await fn();
      if (v) setView(v);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const d = view.draft;
  const editable = view.status === "draft" || view.status === "approved";
  const claims = d?.blocks.flatMap((b) => b.claims) ?? [];
  const blockingText = d?.textFlags.filter((f) => f.severity === "block") ?? [];

  return (
    <div className="space-y-4">
      {view.simulated && <SimulatedBanner />}
      <div>
        {view.gapId && <Link href={`/gaps/${view.gapId}`} className="text-xs text-muted hover:text-text">← {view.gapTitle ?? "Gap"}</Link>}
        <h1 className="mt-1 text-2xl font-semibold leading-8">{d?.title ?? "Article draft"}</h1>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
          <span>{d ? (d.mode === "edit" ? `Edit to "${d.targetArticle?.title}"` : "New article") : ""}</span>
          <Tag tone={view.status === "published" ? "green" : view.status === "failed" ? "red" : view.status === "approved" ? "blue" : "gray"}>{STATUS_LABEL[view.status]}</Tag>
        </div>
      </div>

      {view.status === "drafting" && (
        <section className="rounded-xl border border-border bg-surface p-4" aria-live="polite">
          <h2 className="font-semibold">Drafting…</h2>
          <ol className="mt-2 space-y-1 text-sm">
            {view.progress.map((p, i) => <li key={i}>{TOOL_LABEL[p.tool] ?? p.tool} {p.query && <span className="text-muted">{p.query}</span>}</li>)}
          </ol>
        </section>
      )}
      {view.status === "failed" && <section className="rounded-lg border border-warning bg-surface p-4 text-sm"><strong className="text-warning">Drafting failed.</strong> {view.error}</section>}

      {d && (
        <>
          <section className="rounded-xl border border-border bg-surface p-4">
            <h2 className="font-semibold">What this draft does</h2>
            <p className="mt-1 text-sm">{d.summaryOfChanges}</p>
            <p className="mt-2 text-xs text-muted">
              {claims.filter((c) => c.evidenceType === "retrieved").length} claims from source · {claims.filter((c) => c.evidenceType === "inferred").length} AI interpretation (incl. headings) · {claims.filter((c) => c.flags.length).length} flagged
            </p>
          </section>

          {(view.blockers.length > 0 || d.textFlags.length > 0) && (
            <section className={`rounded-lg border bg-surface p-4 ${view.blockers.length ? "border-warning" : "border-border"}`}>
              {view.blockers.length > 0 && <h2 className="font-semibold">Before you can approve: {view.blockers.join("; ")}</h2>}
              <ul className="mt-2 space-y-1">
                {d.textFlags.map((f, i) => (
                  <li key={i} className={`flex items-start gap-1.5 text-sm ${f.severity === "block" ? "text-warning" : "text-inferred"}`}>
                    <IconWarn /> <span>{f.message}{f.excerpt && <span className="ml-1 text-muted">“{f.excerpt}”</span>}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <nav aria-label="Draft views" className="flex border-b border-border">
            {(["claims", "preview", ...(view.diff ? ["changes"] as const : [])] as const).map((t) => (
              <button key={t} type="button" onClick={() => setTab(t)} aria-pressed={tab === t}
                className={`-mb-px border-b-2 px-3.5 py-2 text-sm ${tab === t ? "border-accent font-bold text-text" : "border-transparent font-medium text-muted hover:text-text"}`}>
                {t === "claims" ? "Review claims" : t === "preview" ? "Preview" : "Changes"}
              </button>
            ))}
          </nav>

          {tab === "claims" && (
            <ul className="space-y-2">
              {d.blocks.flatMap((b) => b.claims.map((c) => (
                <ClaimRow key={c.id} c={c} kind={b.kind} editable={editable}
                  onChange={(change) => run(() => post<DraftView>(`/api/articles/${view.id}/claims`, { claimId: c.id, ...change }))} />
              )))}
            </ul>
          )}
          {tab === "preview" && <section className="rounded-xl border border-border bg-surface p-5"><MarkdownPreview markdown={d.markdown} /></section>}
          {tab === "changes" && view.diff && (
            <section className="overflow-x-auto rounded-xl border border-border bg-surface p-2 font-mono text-xs leading-relaxed">
              {view.diff.map((part, i) => part.value.replace(/\n$/, "").split("\n").map((line, j) => (
                <div key={`${i}-${j}`} className={`whitespace-pre-wrap px-2 ${part.added ? "border-l-2 border-retrieved text-retrieved" : part.removed ? "border-l-2 border-warning text-warning line-through" : "text-muted"}`}>
                  <span aria-hidden className="mr-2 select-none">{part.added ? "+" : part.removed ? "−" : " "}</span>
                  <span className="sr-only">{part.added ? "Added: " : part.removed ? "Removed: " : ""}</span>{line || " "}
                </div>
              )))}
            </section>
          )}

          <section className="rounded-xl border border-border bg-surface p-4">
            {error && <p className="mb-2 text-sm text-warning">{error}</p>}
            {view.status === "draft" && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-muted">{view.blockers.length ? "Resolve the items above to approve." : "Every flagged claim is resolved."}</p>
                <button type="button" disabled={view.blockers.length > 0 || blockingText.length > 0} onClick={() => run(() => post<DraftView>(`/api/articles/${view.id}/approve`))}
                  className="inline-flex h-8 items-center justify-center whitespace-nowrap rounded-md bg-accent px-3 text-sm font-semibold text-accent-text hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-hover disabled:text-subtle">Approve draft</button>
              </div>
            )}
            {view.status === "approved" && publish.step === "idle" && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm">Approved. Nothing has been sent to the help center yet.</p>
                <button type="button" onClick={() => run(async () => {
                  const p = await post<{ id: string; destination: string; content: { body: string } }>(`/api/articles/${view.id}/publish-preview`);
                  setPublish({ step: "preview", preview: p, markAddressed: true, busy: false });
                })} className="inline-flex h-8 items-center whitespace-nowrap rounded-md bg-hover px-3 text-sm font-semibold text-text shadow-[inset_0_0_0_1px_var(--gray-30)] hover:bg-border-subtle">Send to help center…</button>
              </div>
            )}
            {publish.step === "preview" && (
              <div className="rounded-lg border border-accent bg-accent-soft/40 p-3" role="dialog" aria-label="Confirm help center draft">
                <p className="text-sm font-semibold">Confirm: {publish.preview.destination}</p>
                <p className="mt-0.5 text-xs text-muted">It arrives as a draft. Publishing it to customers still happens in the help center.</p>
                <label className="mt-2 flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={publish.markAddressed} onChange={(e) => setPublish({ ...publish, markAddressed: e.target.checked })} />
                  Mark the gap as addressed
                </label>
                <div className="mt-3 flex flex-wrap justify-end gap-2">
                  <button type="button" onClick={() => setPublish({ step: "idle" })} className="inline-flex h-8 items-center whitespace-nowrap rounded-md bg-hover px-3 text-sm font-semibold text-text shadow-[inset_0_0_0_1px_var(--gray-30)] hover:bg-border-subtle">Cancel</button>
                  <button type="button" disabled={publish.busy} onClick={() => run(async () => {
                    setPublish({ ...publish, busy: true });
                    try {
                      const r = await post<{ destination: string; committedAt: string }>("/api/articles/publish-commit", { previewId: publish.preview.id, markGapAddressed: publish.markAddressed });
                      setPublish({ step: "done", destination: r.destination, committedAt: r.committedAt });
                      const res = await fetch(`/api/articles/${view.id}`, { cache: "no-store" });
                      if (res.ok) return (await res.json()) as DraftView;
                    } catch (e) {
                      setPublish({ step: "idle" });
                      throw e;
                    }
                  })} className="inline-flex h-8 items-center justify-center whitespace-nowrap rounded-md bg-accent px-3 text-sm font-semibold text-accent-text hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-hover disabled:text-subtle">
                    {publish.busy ? "Sending…" : d.mode === "edit" ? "Send update draft to help center" : "Create draft in help center"}
                  </button>
                </div>
              </div>
            )}
            {(publish.step === "done" || view.status === "published") && (
              <p role="status" className="text-sm text-retrieved">
                {publish.step === "done" ? `Sent by you ${relativeTime(publish.committedAt)}: ${publish.destination}.` : `Sent to the help center as a draft (${view.receiptExternalId}).`}
              </p>
            )}
          </section>
          <p className="text-xs text-muted">{view.simulated ? "Simulated: no model cost" : `Model cost $${view.costUsd.toFixed(3)}`}</p>
        </>
      )}
    </div>
  );
}
