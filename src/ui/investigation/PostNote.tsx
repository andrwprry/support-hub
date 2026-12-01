"use client";

import { useState } from "react";
import type { DraftFlag } from "@/domain";
import { IconWarn } from "./icons";

interface Preview {
  id: string;
  destination: string;
  content: { ticketId: string; body: string; flags: DraftFlag[] };
  expiresAt: string;
}

type State =
  | { step: "idle" }
  | { step: "loading" }
  | { step: "preview"; preview: Preview; acknowledged: boolean; posting: boolean }
  | { step: "posted"; destination: string; committedAt: string }
  | { step: "error"; message: string };

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "Something went wrong.");
  return json as T;
}

/**
 * The one confirm pattern for external writes (Stage 1 §5.5): preview the exact content and
 * destination, confirm with a button that names both, then show a persistent receipt.
 */
export function PostNote({ investigationId, body }: { investigationId: string; body: string }) {
  const [state, setState] = useState<State>({ step: "idle" });

  async function preview() {
    setState({ step: "loading" });
    try {
      const p = await post<Preview>("/api/actions/preview", { investigationId, body });
      setState({ step: "preview", preview: p, acknowledged: false, posting: false });
    } catch (e) {
      setState({ step: "error", message: (e as Error).message });
    }
  }

  async function commit(s: Extract<State, { step: "preview" }>) {
    setState({ ...s, posting: true });
    try {
      const r = await post<{ destination: string; committedAt: string }>("/api/actions/commit", { previewId: s.preview.id, acknowledgeFlags: s.acknowledged });
      setState({ step: "posted", destination: r.destination, committedAt: r.committedAt });
    } catch (e) {
      setState({ step: "error", message: (e as Error).message });
    }
  }

  if (state.step === "posted")
    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="rounded-md border border-retrieved px-3 py-2 text-sm text-retrieved">
          Posted by you at {new Date(state.committedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}: {state.destination}.
        </p>
        <button type="button" onClick={preview} className="text-xs text-muted underline decoration-dotted">Post another note…</button>
      </div>
    );

  // A preview is only valid for the exact text it was made from; editing drops it. A posted receipt stays.
  if (state.step === "preview" && state.preview.content.body !== body.trim()) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={preview} className="rounded-md border border-border px-3 py-1.5 text-sm hover:border-accent">Post as private note…</button>
        <span className="text-xs text-muted">The draft changed, so the earlier preview was discarded.</span>
      </div>
    );
  }

  if (state.step === "preview") {
    const p = state.preview;
    const blocking = p.content.flags.filter((f) => f.severity === "block");
    const canPost = !state.posting && (blocking.length === 0 || state.acknowledged);
    return (
      <div className="rounded-md border-2 border-accent bg-bg p-3" role="dialog" aria-label="Confirm private note">
        <p className="text-sm font-semibold">Confirm: {p.destination}</p>
        <p className="mt-0.5 text-xs text-muted">This exact text will be posted. Customers can&apos;t see private notes.</p>
        <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded border border-border bg-surface p-2 font-sans text-sm">{p.content.body}</pre>
        {p.content.flags.length > 0 && (
          <ul className="mt-2 space-y-1">
            {p.content.flags.map((f, i) => (
              <li key={i} className={`flex items-start gap-1.5 text-sm ${f.severity === "block" ? "text-warning" : "text-inferred"}`}>
                <IconWarn />
                <span>
                  {f.message}
                  {f.excerpt && <span className="ml-1 text-muted">“{f.excerpt}”</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
        {blocking.length > 0 && (
          <label className="mt-2 flex items-start gap-2 text-sm">
            <input type="checkbox" checked={state.acknowledged} onChange={(e) => setState({ ...state, acknowledged: e.target.checked })} className="mt-1" />
            I&apos;ve reviewed the flagged issues and want to post anyway.
          </label>
        )}
        <div className="mt-3 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={() => setState({ step: "idle" })} className="rounded-md border border-border px-3 py-1.5 text-sm">Cancel</button>
          <button type="button" disabled={!canPost} onClick={() => commit(state)}
            className="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-accent-text disabled:opacity-50">
            {state.posting ? "Posting…" : `Post private note to ${p.content.ticketId}`}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={preview} disabled={state.step === "loading" || !body.trim()}
        className="rounded-md border border-border px-3 py-1.5 text-sm hover:border-accent disabled:opacity-50">
        {state.step === "loading" ? "Checking…" : "Post as private note…"}
      </button>
      {state.step === "error" && <span className="text-sm text-warning">{state.message}</span>}
    </div>
  );
}
