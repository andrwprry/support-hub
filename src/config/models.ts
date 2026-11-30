/**
 * Model routing per step (Stage 2 §6.6). Change models here, never in code.
 * Moving a step to a cheaper model should be backed by an eval run.
 */
export type LlmStep = "investigation" | "article_drafting" | "draft_check" | "brand_voice_check" | "gap_merge";

export interface StepModelConfig {
  model: string;
  /** Opus 5.5 / Haiku 5.5 default to "medium"; set explicitly so behavior doesn't drift. */
  effort: "low" | "medium" | "high" | "xhigh" | "max";
  maxTokens: number;
}

export const STEP_MODELS: Record<LlmStep, StepModelConfig> = {
  investigation: { model: "claude-opus-5-5", effort: "high", maxTokens: 64000 },
  article_drafting: { model: "claude-opus-5-5", effort: "high", maxTokens: 64000 },
  draft_check: { model: "claude-haiku-5-5", effort: "low", maxTokens: 4000 },
  brand_voice_check: { model: "claude-haiku-5-5", effort: "low", maxTokens: 4000 },
  gap_merge: { model: "claude-haiku-5-5", effort: "low", maxTokens: 8000 },
};
