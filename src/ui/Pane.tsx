/** ATLAS pane: a card with a header (meta label + actions), a body and an optional footer note. */
export function Pane({ label, actions, footer, children, className = "", ...rest }: {
  label: string;
  actions?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
} & React.HTMLAttributes<HTMLElement>) {
  return (
    <section className={`overflow-hidden rounded-xl border border-border bg-surface ${className}`} {...rest}>
      <div className="flex min-h-[52px] flex-wrap items-center gap-2 border-b border-border-subtle px-4 py-3">
        <span className="meta mr-auto">{label}</span>
        {actions}
      </div>
      <div className="p-4">{children}</div>
      {footer && <div className="border-t border-border-subtle px-4 py-3 text-xs text-subtle">{footer}</div>}
    </section>
  );
}

/** A titled block inside a pane body. */
export function Block({ title, children, tone }: { title: string; children: React.ReactNode; tone?: "verify" }) {
  return (
    <section className={tone === "verify" ? "rounded-lg border border-inferred/40 bg-inferred-soft/60 p-3" : ""}>
      <h3 className="text-sm font-semibold text-text">{title}</h3>
      <div className="mt-1.5">{children}</div>
    </section>
  );
}
