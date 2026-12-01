import Link from "next/link";
import type { GapStatus } from "@/domain";
import { listGaps } from "@/services/gaps";
import { relativeTime } from "@/ui/format";
import { GAP_TYPE_LABEL, SeverityBadge } from "@/ui/gaps/labels";

export const dynamic = "force-dynamic";

const STATUSES: (GapStatus | "all")[] = ["open", "addressed", "dismissed", "all"];

export default async function GapsPage({ searchParams }: { searchParams: Promise<{ kind?: string; status?: string }> }) {
  const sp = await searchParams;
  const kind = sp.kind === "product" ? "product" : "docs";
  const status = (STATUSES as string[]).includes(sp.status ?? "") ? (sp.status as GapStatus | "all") : "open";
  const gaps = listGaps({ kind, status });
  const href = (k: string, s: string) => `/gaps?kind=${k}&status=${s}`;

  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-border bg-surface p-5">
        <h1 className="text-2xl font-semibold leading-8">{kind === "docs" ? "Documentation gaps" : "Feature requests"}</h1>
        <p className="mt-1 text-sm text-muted">
          Found in real support activity: every investigation proposes gaps, and matching ones are merged. Ranked by impact: tickets, distinct customers and severity.
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <nav aria-label="Gap type" className="flex border-b border-border">
            {[["docs", "Documentation"], ["product", "Feature requests"]].map(([k, label]) => (
              <Link key={k} href={href(k!, status)} aria-current={kind === k ? "page" : undefined}
                className={`-mb-px border-b-2 px-3.5 py-2 text-sm ${kind === k ? "border-accent font-bold text-text" : "border-transparent font-medium text-muted hover:text-text"}`}>{label}</Link>
            ))}
          </nav>
          <nav aria-label="Status" className="flex flex-wrap gap-1 text-sm">
            {STATUSES.map((s) => (
              <Link key={s} href={href(kind, s)} aria-current={status === s ? "page" : undefined}
                className={`inline-flex h-6 items-center rounded-full border px-2 text-xs font-medium capitalize ${status === s ? "border-accent/40 bg-accent-soft text-accent-strong" : "border-border text-muted hover:text-text"}`}>{s}</Link>
            ))}
          </nav>
        </div>
      </section>

      {gaps.length === 0 ? (
        <section className="rounded-xl border border-border bg-surface p-5 text-sm text-muted">
          Nothing here yet. Gaps appear as investigations find them. For the demo, load the history with <code>npm run demo:seed</code>.
        </section>
      ) : (
        <section className="overflow-hidden rounded-xl border border-border bg-surface">
          <table className="w-full text-sm">
            <thead className="hidden border-b border-border text-left text-xs uppercase tracking-wide text-muted sm:table-header-group">
              <tr>
                <th className="px-4 py-2 font-medium">Gap</th>
                <th className="px-2 py-2 text-right font-medium">Tickets</th>
                <th className="px-2 py-2 text-right font-medium">Customers</th>
                <th className="px-2 py-2 font-medium">Severity</th>
                <th className="px-2 py-2 font-medium">Last seen</th>
                <th className="px-4 py-2 text-right font-medium">Impact</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {gaps.map((g) => (
                <tr key={g.id} className="block px-4 py-3 sm:table-row sm:p-0">
                  <td className="block sm:table-cell sm:px-4 sm:py-3">
                    <Link href={`/gaps/${g.id}`} className="font-medium hover:text-link">{g.title}</Link>
                    <div className="mt-0.5 text-xs text-muted">
                      {GAP_TYPE_LABEL[g.type]}{g.productArea && ` · ${g.productArea}`}
                      {g.newSinceStatusChange > 0 && <span className="text-warning"> · {g.newSinceStatusChange} new since {g.status}</span>}
                    </div>
                  </td>
                  <td className="inline-block pr-3 text-xs text-muted sm:table-cell sm:px-2 sm:py-3 sm:text-right sm:text-sm sm:text-text">
                    <span className="sm:hidden">Tickets </span>{g.tickets}
                  </td>
                  <td className="inline-block pr-3 text-xs text-muted sm:table-cell sm:px-2 sm:py-3 sm:text-right sm:text-sm sm:text-text">
                    <span className="sm:hidden">Customers </span>{g.accounts}
                  </td>
                  <td className="inline-block pr-3 sm:table-cell sm:px-2 sm:py-3"><SeverityBadge severity={g.severity} /></td>
                  <td className="inline-block pr-3 text-xs text-muted sm:table-cell sm:px-2 sm:py-3">{relativeTime(g.lastSeenAt)}</td>
                  <td className="hidden px-4 py-3 text-right font-mono sm:table-cell">{g.score}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
