/** Normalizes text for quote matching: case, whitespace, curly quotes, dashes. */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[‘’‛]/g, "'")
    .replace(/[“”‟]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

export function containsQuote(haystack: string, quote: string): boolean {
  const q = normalize(quote).replace(/^["']|["']$/g, "");
  return q.length > 0 && normalize(haystack).includes(q);
}
