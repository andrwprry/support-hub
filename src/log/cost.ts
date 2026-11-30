import { MODEL_PRICES } from "@/config/model-prices";

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}

/** Cost in USD, or null when the model has no configured price (logged, never guessed). */
export function costUsd(model: string, u: TokenUsage): number | null {
  const p = MODEL_PRICES[model];
  if (!p) return null;
  const promptTokens = u.inputTokens + u.cacheReadTokens + u.cacheWriteTokens;
  const long = p.longPrompt && promptTokens > p.longPrompt.thresholdTokens ? p.longPrompt : null;
  const input = long?.input ?? p.input;
  const output = long?.output ?? p.output;
  const usd =
    (u.inputTokens * input + u.outputTokens * output + u.cacheReadTokens * p.cacheRead + u.cacheWriteTokens * p.cacheWrite) /
    1_000_000;
  return Math.round(usd * 1e6) / 1e6;
}
