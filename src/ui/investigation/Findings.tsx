"use client";

import { useState } from "react";
import type { Finding } from "@/domain";
import { relativeTime } from "../format";
import { CorrectFinding } from "./Feedback";
import { Tag } from "../Tag";
import { IconInferred, IconSource, IconWarn } from "./icons";

export function EvidenceLabel({ type }: { type: Finding["evidenceType"] }) {
  return type === "retrieved" ? (
    <Tag tone="green"><IconSource /> From source</Tag>
  ) : (
    <Tag tone="orange"><IconInferred /> AI interpretation</Tag>
  );
}

const DOWNGRADE: Partial<Record<Finding["citationStatus"], string>> = {
  source_not_fetched: "Cited source could not be confirmed: it wasn't retrieved in this investigation.",
  quote_not_found: "The quoted text wasn't found in the cited source, so this is shown as an interpretation.",
};

export function FindingCard({ f, investigationId }: { f: Finding; investigationId: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const warning = DOWNGRADE[f.citationStatus];
  return (
    <li id={`finding-${f.id}`} className={`scroll-mt-32 rounded-lg border bg-surface p-3 ${f.evidenceType === "retrieved" ? "border-border" : "border-dashed border-border"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs text-muted">{f.id}</span>
        <EvidenceLabel type={f.evidenceType} />
      </div>
      <p className="mt-1.5 text-sm">{f.statement}</p>
      {f.evidenceType === "retrieved" && f.quote && (
        <blockquote className="mt-2 border-l-2 border-retrieved pl-3 text-sm text-muted">“{f.quote}”</blockquote>
      )}
      {warning && (
        <p className="mt-2 flex items-start gap-1.5 text-xs text-warning"><IconWarn /> {warning}</p>
      )}
      {f.basedOn.length > 0 && (
        <p className="mt-2 text-xs text-muted">
          Based on{" "}
          {f.basedOn.map((id, i) => (
            <span key={id}>{i > 0 && ", "}<a href={`#finding-${id}`} className="font-mono underline decoration-dotted">{id}</a></span>
          ))}
        </p>
      )}
      {f.sources.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {f.sources.map((s) => (
            <button key={s.id} type="button" onClick={() => setOpen(open === s.id ? null : s.id)} aria-expanded={open === s.id}
              className="max-w-full truncate rounded-full border border-border px-2 py-0.5 text-left text-xs text-muted hover:border-accent hover:text-text">
              {s.title}{s.visibility === "internal" && <span className="ml-1 text-muted">· internal</span>}
            </button>
          ))}
        </div>
      )}
      {open && (() => {
        const s = f.sources.find((x) => x.id === open)!;
        return (
          <div className="mt-2 rounded bg-bg p-2 text-xs text-muted">
            <div>{s.kind.replace("_", " ")} · {s.connector} · {s.visibility} · retrieved {relativeTime(s.retrievedAt)}</div>
            {s.url && <a href={s.url} className="mt-1 block break-all text-link underline" target="_blank" rel="noreferrer noopener">{s.url}</a>}
          </div>
        );
      })()}
      <CorrectFinding investigationId={investigationId} findingId={f.id} />
    </li>
  );
}
