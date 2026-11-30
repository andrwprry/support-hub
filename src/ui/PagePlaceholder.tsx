export function PagePlaceholder({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-border bg-surface p-6">
      <h1 className="text-lg font-semibold">{title}</h1>
      <div className="mt-2 text-sm text-muted">{children}</div>
    </section>
  );
}
