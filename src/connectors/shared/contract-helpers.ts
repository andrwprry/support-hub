/** Assertions shared by every connector contract suite. Test-only. */
import { expect } from "vitest";
import { SourceRefInput, type ToolResult } from "@/domain";

export function expectWellFormed<T>(r: ToolResult<T>) {
  expect(typeof r.text).toBe("string");
  expect(r.text.length).toBeGreaterThan(0);
  for (const s of r.sources) {
    const parsed = SourceRefInput.safeParse(s.ref);
    expect(parsed.error?.issues, `invalid source ${s.ref.title}`).toBeUndefined();
    expect(s.text.length).toBeGreaterThan(0);
    // The model sees r.text; each source's text must be inside it so quotes can be verified.
    expect(r.text).toContain(s.text);
  }
}

export const CONTACT_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|\+?\d[\d\s().-]{8,}\d/i;
