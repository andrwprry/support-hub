"use client";

import { useState } from "react";
import type { DraftFlag, Finding } from "@/domain";
import { IconWarn } from "./icons";
import { PostNote } from "./PostNote";

export function DraftPanel({ investigationId, draft, flags, findings }: {
  investigationId: string;
  draft: { body: string; reliesOn: string[] };
  flags: DraftFlag[];
  findings: Finding[];
}) {
  const [body, setBody] = useState(draft.body);
  const [copied, setCopied] = useState(false);
  const blocking = flags.filter((f) => f.severity === "block");
  const edited = body !== draft.body;

  async function copy() {
    await navigator.clipboard.writeText(body);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    void fetch(`/api/investigations/${investigationId}/first-action`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "copied_draft" }) });
  }

  return (
    <section aria-labelledby="draft-h" className="rounded-lg border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="draft-h" className="font-semibold">Customer draft</h2>
        <span className="text-xs text-muted">Not sent. You review, edit and send it.</span>
      </div>
      {flags.length > 0 ? (
        <ul className="mt-3 space-y-1.5">
          {flags.map((f, i) => (
            <li key={i} className={`flex items-start gap-1.5 text-sm ${f.severity === "block" ? "text-warning" : "text-inferred"}`}>
              <IconWarn />
              <span>{f.message}{f.excerpt && <span className="ml-1 text-muted">“{f.excerpt}”</span>}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-retrieved">Checks passed: no pricing or deal details, other customers, internal links or brand voice issues.</p>
      )}
      <label htmlFor="draft-body" className="sr-only">Draft</label>
      <textarea id="draft-body" value={body} onChange={(e) => setBody(e.target.value)} rows={Math.min(24, body.split("\n").reduce((n, line) => n + Math.max(1, Math.ceil(line.length / 80)), 0) + 1)}
        className="mt-3 w-full rounded-md border border-border bg-bg p-3 text-sm leading-relaxed" />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted">
          Relies on {draft.reliesOn.map((id) => {
            const f = findings.find((x) => x.id === id);
            return <a key={id} href={`#finding-${id}`} className={`mr-1 font-mono underline decoration-dotted ${f?.evidenceType === "inferred" ? "text-inferred" : ""}`}>{id}</a>;
          })}
          {edited && <span className="ml-2">· Edited: checks run again when you post.</span>}
        </p>
        <div className="flex items-center gap-2">
          {blocking.length > 0 && <span className="text-xs text-warning">Fix {blocking.length} flagged issue{blocking.length > 1 ? "s" : ""} before sending</span>}
          <button type="button" onClick={copy} className="rounded-md border border-border px-3 py-1.5 text-sm hover:border-accent">
            {copied ? "Copied" : "Copy draft"}
          </button>
        </div>
      </div>
      <div className="mt-3 border-t border-border pt-3">
        <PostNote investigationId={investigationId} body={body} />
      </div>
    </section>
  );
}
