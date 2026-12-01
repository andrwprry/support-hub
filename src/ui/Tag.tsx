/** Scoop Tag: small filled label. Tone carries meaning together with the text, never alone. */
const TONES = {
  gray: "bg-hover text-muted",
  blue: "bg-accent-soft text-accent-strong",
  green: "bg-retrieved-soft text-retrieved",
  orange: "bg-inferred-soft text-inferred",
  red: "bg-warning-soft text-warning",
} as const;

export type TagTone = keyof typeof TONES;

export function Tag({ tone = "gray", children, className = "" }: { tone?: TagTone; children: React.ReactNode; className?: string }) {
  return <span className={`inline-flex h-5 items-center gap-1.5 whitespace-nowrap rounded px-1.5 text-xs font-semibold ${TONES[tone]} ${className}`}>{children}</span>;
}
