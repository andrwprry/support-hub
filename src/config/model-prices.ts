/**
 * USD per million tokens. Source: Anthropic first-party API price list as of 2026-11-03.
 * Re-check against current published pricing before relying on these numbers for pricing decisions.
 * cacheWrite assumes the 5-minute cache TTL (1.25x input).
 */
export interface ModelPrice {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  /** Haiku 5.5 charges more above 100K prompt tokens. */
  longPrompt?: { thresholdTokens: number; input: number; output: number };
}

export const MODEL_PRICES: Record<string, ModelPrice> = {
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  "claude-haiku-5-5": {
    input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125,
    longPrompt: { thresholdTokens: 100_000, input: 0.5, output: 2.5 },
  },
};

export const PRICES_AS_OF = "2026-11-03";
