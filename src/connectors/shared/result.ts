import type { SourceRefInput, ToolResult } from "@/domain";

/** Builds a ToolResult whose overall text is the concatenation of each source's text. */
export function toolResult<T>(data: T, sources: { ref: SourceRefInput; text: string }[], header?: string): ToolResult<T> {
  const parts = sources.map((s) => `[${s.ref.kind}: ${s.ref.title}]\n${s.text}`);
  const text = [header, ...parts].filter(Boolean).join("\n\n") || "No results.";
  return { data, sources, text };
}

export class ScopeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ScopeError";
  }
}

export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotFoundError";
  }
}
