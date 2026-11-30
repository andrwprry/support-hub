import Link from "next/link";
import { listInvestigations, listOpenTickets, isSimulated } from "@/services/investigations";
import { OUTCOME_LABEL, relativeTime } from "@/ui/format";
import { SimulatedBanner } from "@/ui/investigation/SimulatedBanner";
import { startInvestigation } from "./actions";

export const dynamic = "force-dynamic";

export default async function InvestigatePage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const [tickets, recent, { error }] = [await listOpenTickets(), listInvestigations(), await searchParams];
  return (
    <div className="space-y-6">
      {isSimulated() && <SimulatedBanner />}
      <section className="rounded-lg border border-border bg-surface p-5">
        <h1 className="text-lg font-semibold">Investigate a ticket</h1>
        <p className="mt-1 text-sm text-muted">Gathers the ticket, account, similar tickets, help center articles and calls. Nothing is sent or changed.</p>
        <form action={startInvestigation} className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]">
          <label className="sr-only" htmlFor="ticketId">Ticket ID</label>
          <input id="ticketId" name="ticketId" list="open-tickets" required placeholder="Ticket ID, e.g. AFO-1201"
            className="rounded-md border border-border bg-bg px-3 py-2 text-sm" autoComplete="off" />
          <datalist id="open-tickets">{tickets.map((t) => <option key={t.id} value={t.id}>{t.subject}</option>)}</datalist>
          <button className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-text">Investigate</button>
          <details className="sm:col-span-2">
            <summary className="cursor-pointer text-sm text-muted">Add context (optional)</summary>
            <textarea name="extraContext" rows={3} maxLength={2000} placeholder="Anything you already know that isn't in the ticket"
              className="mt-2 w-full rounded-md border border-border bg-bg px-3 py-2 text-sm" />
          </details>
        </form>
        {error === "missing-ticket" && <p className="mt-2 text-sm text-warning">Enter a ticket ID.</p>}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-border bg-surface p-5">
          <h2 className="font-semibold">Open tickets</h2>
          <ul className="mt-3 divide-y divide-border">
            {tickets.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 py-2">
                <div className="min-w-0">
                  <div className="truncate text-sm">{t.subject}</div>
                  <div className="text-xs text-muted">{t.id} · {t.productArea ?? "General"} · {relativeTime(t.updatedAt)}</div>
                </div>
                <form action={startInvestigation}>
                  <input type="hidden" name="ticketId" value={t.id} />
                  <button className="shrink-0 rounded-md border border-border px-2.5 py-1 text-xs hover:border-accent">Investigate</button>
                </form>
              </li>
            ))}
          </ul>
        </section>
        <section className="rounded-lg border border-border bg-surface p-5">
          <h2 className="font-semibold">Recent investigations</h2>
          {recent.length === 0 ? <p className="mt-3 text-sm text-muted">None yet.</p> : (
            <ul className="mt-3 divide-y divide-border">
              {recent.map((r) => (
                <li key={r.id} className="py-2">
                  <Link href={`/investigate/${r.id}`} className="flex items-center justify-between gap-3 text-sm hover:text-accent">
                    <span>{r.ticketId}</span>
                    <span className="text-xs text-muted">
                      {r.status === "completed" ? `${OUTCOME_LABEL[r.outcome ?? ""] ?? r.outcome} · ${r.confidence} confidence` : r.status} · {relativeTime(r.startedAt)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
