/** Scoop Button variants as class strings (32px default height, 6px radius, 600 weight). */
const base = "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-semibold disabled:cursor-not-allowed disabled:bg-hover disabled:text-subtle disabled:shadow-none";
const size = { sm: "h-6 px-2 text-xs", md: "h-8 px-3 text-sm", lg: "h-10 px-4 text-sm" } as const;
const variant = {
  primary: "bg-accent text-accent-text hover:bg-accent-hover",
  outlined: "bg-transparent text-accent-strong shadow-[inset_0_0_0_1px_var(--primary-100)] hover:bg-accent-soft",
  secondary: "bg-hover text-text shadow-[inset_0_0_0_1px_var(--gray-30)] hover:bg-border-subtle",
  ghost: "bg-transparent text-muted hover:bg-hover hover:text-text",
  danger: "bg-warning text-accent-text",
} as const;

export function btn(v: keyof typeof variant = "primary", s: keyof typeof size = "md") {
  return `${base} ${size[s]} ${variant[v]}`;
}
