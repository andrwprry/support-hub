/** Small keyword scorer for mock adapters (real adapters use their system's search). */
const STOP = new Set(
  "a an and are as at be but by can do does for from has have how i in is it its my no not of on or our so that the their them there this to was we what when where which who why will with you your".split(" "),
);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !STOP.has(t));
}

/** Fraction of query tokens present in the document (0..1). */
export function keywordScore(query: string, document: string): number {
  const q = new Set(tokenize(query));
  if (q.size === 0) return 0;
  const d = new Set(tokenize(document));
  let hits = 0;
  for (const t of q) if (d.has(t)) hits++;
  return hits / q.size;
}

export function rank<T>(items: T[], query: string, text: (t: T) => string, minScore = 0.25): T[] {
  return items
    .map((item) => ({ item, score: keywordScore(query, text(item)) }))
    .filter((x) => x.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.item);
}
