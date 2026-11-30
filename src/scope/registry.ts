/**
 * Per-investigation source registry (Stage 2 §1.3). Every tool result is registered here and
 * relabelled with short ids (S1, S2...). The model may only cite these ids; app code later
 * resolves citations, attaches retrievedAt and checks quotes against the exact text shown.
 */
import type { SourceRef, SourceRefInput, ToolResult } from "@/domain";

interface Entry {
  ref: SourceRef;
  /** Every rendering of this source the model has seen (search snippet, full body...). */
  texts: string[];
}

export const sourceKey = (r: Pick<SourceRefInput, "kind" | "externalId">) => `${r.kind}:${r.externalId}`;

export class SourceRegistry {
  private readonly byId = new Map<string, Entry>();
  private readonly byKey = new Map<string, string>();

  /** Registers a tool result and returns the labelled text to show the model. */
  register<T>(result: ToolResult<T>, header?: string): string {
    const blocks = result.sources.map(({ ref, text }) => {
      const id = this.add(ref, text);
      return `[${id} ${sourceKey(ref)}] ${ref.title} (${ref.visibility})\n${text}`;
    });
    const intro = header ?? firstLineIfHeader(result);
    return [intro, ...blocks].filter(Boolean).join("\n\n") || "No results.";
  }

  private add(ref: SourceRefInput, text: string): string {
    const key = sourceKey(ref);
    const existing = this.byKey.get(key);
    if (existing) {
      const e = this.byId.get(existing)!;
      if (!e.texts.includes(text)) e.texts.push(text);
      // Keep the latest retrieval time.
      if (ref.retrievedAt > e.ref.retrievedAt) e.ref = { ...e.ref, retrievedAt: ref.retrievedAt };
      return existing;
    }
    const id = `S${this.byId.size + 1}`;
    this.byId.set(id, { ref: { ...ref, id }, texts: [text] });
    this.byKey.set(key, id);
    return id;
  }

  get(id: string): SourceRef | undefined {
    return this.byId.get(id)?.ref;
  }

  texts(id: string): string[] {
    return this.byId.get(id)?.texts ?? [];
  }

  all(): SourceRef[] {
    return [...this.byId.values()].map((e) => e.ref);
  }
}

/** Connectors put a summary header ("3 matches in the 2 calls searched") before the sources. */
function firstLineIfHeader<T>(r: ToolResult<T>): string | undefined {
  const first = r.sources[0];
  if (!first) return r.text;
  const idx = r.text.indexOf(`[${first.ref.kind}: ${first.ref.title}]`);
  return idx > 0 ? r.text.slice(0, idx).trim() : undefined;
}
