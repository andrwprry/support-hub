"use client";

import { useState } from "react";

export async function sendRating(investigationId: string, body: Record<string, unknown>) {
  const res = await fetch(`/api/investigations/${investigationId}/ratings`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error("Couldn't save your feedback.");
}

export function Feedback({ investigationId }: { investigationId: string }) {
  const [helpful, setHelpful] = useState<boolean | null>(null);
  const [comment, setComment] = useState("");
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");

  async function submit() {
    setState("saving");
    try {
      await sendRating(investigationId, { helpful: helpful ?? undefined, comment: comment || undefined });
      setState("saved");
    } catch {
      setState("error");
    }
  }

  if (state === "saved")
    return (
      <section className="rounded-lg bg-bg p-3 text-sm">
        Thanks.{helpful === false && comment ? " Your comment will guide future investigations (Settings > Guidance)." : ""}
      </section>
    );

  return (
    <section aria-labelledby="fb-h" className="rounded-lg bg-bg p-3">
      <h3 id="fb-h" className="text-sm font-semibold">Was this helpful?</h3>
      <div className="mt-2 flex gap-2">
        {[true, false].map((v) => (
          <button key={String(v)} type="button" aria-pressed={helpful === v} onClick={() => setHelpful(v)}
            className={`h-8 rounded-md px-3 text-sm font-semibold ${helpful === v ? "bg-accent-soft text-accent-strong shadow-[inset_0_0_0_1px_var(--primary-100)]" : "bg-surface text-text shadow-[inset_0_0_0_1px_var(--gray-30)]"}`}>
            {v ? "Helpful" : "Not helpful"}
          </button>
        ))}
      </div>
      {helpful !== null && (
        <>
          <label htmlFor="fb-comment" className="mt-3 block text-sm text-muted">
            {helpful ? "Anything to add? (optional)" : "What was wrong or missing? This becomes guidance for future investigations."}
          </label>
          <textarea id="fb-comment" value={comment} onChange={(e) => setComment(e.target.value)} rows={2} maxLength={2000}
            className="mt-1 w-full rounded-md border border-border bg-surface p-2 text-sm" />
          <div className="mt-2 flex items-center gap-2">
            <button type="button" onClick={submit} disabled={state === "saving"} className="inline-flex h-8 items-center rounded-md bg-accent px-3 text-sm font-semibold text-accent-text hover:bg-accent-hover">
              {state === "saving" ? "Saving…" : "Send feedback"}
            </button>
            {state === "error" && <span className="text-sm text-warning">Couldn&apos;t save. Try again.</span>}
          </div>
        </>
      )}
    </section>
  );
}

export function CorrectFinding({ investigationId, findingId }: { investigationId: string; findingId: string }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");

  if (state === "saved") return <p className="mt-2 text-xs text-retrieved">Correction saved. It will guide future investigations.</p>;
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="mt-2 text-xs text-link hover:underline">
        This is wrong
      </button>
    );
  return (
    <div className="mt-2">
      <label htmlFor={`corr-${findingId}`} className="text-xs text-muted">What&apos;s correct?</label>
      <textarea id={`corr-${findingId}`} value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={2000}
        className="mt-1 w-full rounded-md border border-border bg-surface p-2 text-sm" />
      <div className="mt-1 flex gap-2">
        <button type="button" disabled={!text.trim() || state === "saving"}
          onClick={async () => {
            setState("saving");
            try {
              await sendRating(investigationId, { findingId, correction: text });
              setState("saved");
            } catch {
              setState("error");
            }
          }}
          className="rounded-md bg-accent px-2.5 py-1 text-xs font-medium text-accent-text disabled:opacity-50">Save correction</button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-md border border-border px-2.5 py-1 text-xs">Cancel</button>
        {state === "error" && <span className="text-xs text-warning">Couldn&apos;t save.</span>}
      </div>
    </div>
  );
}
