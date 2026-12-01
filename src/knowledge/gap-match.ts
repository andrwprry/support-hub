/**
 * Deterministic gap matching and ranking (Stage 1 §3.7). Candidates from different
 * investigations are merged when they clearly describe the same gap; weaker matches are only
 * suggested, and a person confirms the merge. A model-based merge (Haiku) can replace
 * `similarity` once the API is connected; the thresholds and flow stay the same.
 */
import type { GapType, Severity } from "@/domain";

export interface GapLike {
  type: GapType;
  title: string;
  relatedArticleIds: string[];
}

export const AUTO_MERGE = 0.55;
export const SUGGEST = 0.3;

const STOP = new Set("a an and are as at be but by can do does doesn don for from has have how in is it its no not of on or so that the this to was what when where which why will with isn says say only".split(" "));

export function tokens(s: string): Set<string> {
  return new Set(
    s.toLowerCase().replace(/['’]/g, "").split(/[^a-z0-9]+/)
      .filter((t) => t.length > 1 && !STOP.has(t))
      .map((t) => (t.length > 4 && t.endsWith("s") ? t.slice(0, -1) : t)),
  );
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const t of a) if (b.has(t)) inter++;
  return inter / (a.size + b.size - inter);
}

/** 0..1. Title overlap, plus evidence that they're about the same articles and the same kind of gap. */
export function similarity(a: GapLike, b: GapLike): number {
  const productA = a.type === "product_gap";
  const productB = b.type === "product_gap";
  if (productA !== productB) return 0; // never merge a feature request into a documentation gap
  let score = jaccard(tokens(a.title), tokens(b.title));
  if (a.relatedArticleIds.some((id) => b.relatedArticleIds.includes(id))) score += 0.25;
  if (a.type === b.type) score += 0.1;
  return Math.min(1, score);
}

export function bestMatch<T extends GapLike>(candidate: GapLike, gaps: T[]): { gap: T; score: number } | null {
  let best: { gap: T; score: number } | null = null;
  for (const g of gaps) {
    const score = similarity(candidate, g);
    if (!best || score > best.score) best = { gap: g, score };
  }
  return best;
}

const SEVERITY_WEIGHT: Record<Severity, number> = { low: 1, medium: 1.5, high: 2 };
const SEVERITY_ORDER: Severity[] = ["low", "medium", "high"];
export const maxSeverity = (a: Severity, b: Severity): Severity => (SEVERITY_ORDER.indexOf(a) >= SEVERITY_ORDER.indexOf(b) ? a : b);

/** Impact score for ranking: more tickets, more distinct customers and higher severity rank higher. */
export function impactScore(g: { tickets: number; accounts: number; severity: Severity }): number {
  return Math.round((g.tickets + 2 * g.accounts) * SEVERITY_WEIGHT[g.severity] * 10) / 10;
}
