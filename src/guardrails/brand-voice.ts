/**
 * Deterministic part of the brand voice check, from the hard-coded guide (prompts/brand-voice.md).
 * A model-based check is added when the real API is connected.
 */
import type { DraftFlag } from "@/domain";

const AVOID: [RegExp, string][] = [
  [/\bunfortunately\b/i, 'Avoid "unfortunately". Say what we can do.'],
  [/\bper our policy\b/i, 'Avoid "per our policy". Explain the reason instead.'],
  [/\bas (previously|already) (stated|mentioned)\b/i, "Don't make the customer feel they missed something."],
  [/\bkindly\b/i, 'Avoid "kindly". Use plain requests.'],
  [/\bapologi[sz]e for any inconvenience\b/i, "Use a specific apology instead of a generic one."],
  [/\byou should have\b/i, "Don't blame the customer."],
  [/\b(as an ai|language model)\b/i, "Drafts are sent by a person, not an AI."],
];

export function checkBrandVoice(body: string): DraftFlag[] {
  const flags: DraftFlag[] = AVOID.filter(([re]) => re.test(body)).map(([re, message]) => ({
    kind: "brand_voice" as const, severity: "warn" as const, message, excerpt: re.exec(body)?.[0],
  }));
  const words = body.trim().split(/\s+/).length;
  if (words > 250) flags.push({ kind: "brand_voice", severity: "warn", message: `Long reply (${words} words). Aim for under 200.` });
  if ((body.match(/!/g) ?? []).length > 2) flags.push({ kind: "brand_voice", severity: "warn", message: "Too many exclamation marks." });
  return flags;
}
