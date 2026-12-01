import Link from "next/link";
import { isSimulated, listInvestigations, listOpenTickets } from "@/services/investigations";
import { btn } from "@/ui/buttons";
import { CONFIDENCE_LABEL, OUTCOME_LABEL, relativeTime } from "@/ui/format";
import { SimulatedBanner } from "@/ui/investigation/SimulatedBanner";
import { Pane } from "@/ui/Pane";
import { InfoTip } from "@/ui/shell/InfoTip";
import { Tag } from "@/ui/Tag";
import { startInvestigation } from "./actions";

export const dynamic = "force-dynamic";

const input = "h-10 w-full rounded-md border border-border bg-surface px-3 text-sm text-text placeholder:text-subtle";

export default async function InvestigatePage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const [tickets, recent, { error }] = [await listOpenTickets(), listInvestigations(), await searchParams];
  return (
    <div className="space-y-6">
      {isSimulated() && <SimulatedBanner />}
      <div className="max-w-xl">
        <h1 className="text-2xl font-semibold leading-8">
          Investigate a ticket
          <InfoTip label="About the Ticket Investigator">
            Reads the ticket thread, the customer&apos;s account and calls, similar resolved tickets and the relevant Help Center articles, then drafts findings and next steps for your review. Nothing is sent or changed.
          </InfoTip>
        </h1>
      </div>

      <form action={startInvestigation} className="rounded-xl border border-border bg-surface p-3 sm:px-5 sm:py-4">
        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <label className="block">
            <span className="text-xs font-medium text-muted">Ticket number</span>
            <input name="ticketId" list="open-tickets" required placeholder="e.g. AFO-1201" autoComplete="off" className={`mt-1 ${input}`} />
            <datalist id="open-tickets">{tickets.map((t) => <option key={t.id} value={t.id}>{t.subject}</option>)}</datalist>
          </label>
          <button className={btn("primary", "lg")}>Investigate</button>
        </div>
        <details className="mt-3">
          <summary className="cursor-pointer text-sm text-link">Additional context (optional)</summary>
          <textarea name="extraContext" rows={3} maxLength={2000}
            placeholder="Anything you already know or have checked, e.g. the customer changed their template on Tuesday."
            className="mt-2 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm placeholder:text-subtle" />
        </details>
        {error === "missing-ticket" && <p className="mt-2 text-sm text-warning">Enter a ticket number.</p>}
      </form>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Pane label="Open tickets" actions={<span className="text-xs text-subtle">{tickets.length}</span>}>
          <ul className="-my-2 divide-y divide-border-subtle">
            {tickets.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 py-2">
                <div className="min-w-0">
                  <div className="truncate text-sm">{t.subject}</div>
                  <div className="text-xs text-subtle">#{t.id} · {t.productArea ?? "General"} · {relativeTime(t.updatedAt)}</div>
                </div>
                <form action={startInvestigation}>
                  <input type="hidden" name="ticketId" value={t.id} />
                  <button className={btn("secondary", "sm")}>Investigate</button>
                </form>
              </li>
            ))}
          </ul>
        </Pane>
        <Pane label="Recent investigations">
          {recent.length === 0 ? (
            <p className="py-8 text-center text-muted">No investigations yet. Enter a ticket number to start.</p>
          ) : (
            <ul className="-my-2 divide-y divide-border-subtle">
              {recent.map((r) => (
                <li key={r.id}>
                  <Link href={`/investigate/${r.id}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm hover:text-link">
                    <span className="font-medium">#{r.ticketId}</span>
                    <span className="flex items-center gap-1.5 text-xs text-subtle">
                      {r.status === "completed" ? (
                        <>
                          <Tag>{OUTCOME_LABEL[r.outcome ?? ""] ?? r.outcome}</Tag>
                          <span>{CONFIDENCE_LABEL[r.confidence ?? ""] ?? r.confidence} confidence</span>
                        </>
                      ) : (
                        <Tag tone={r.status === "failed" ? "red" : "blue"}>{r.status}</Tag>
                      )}
                      <span>· {relativeTime(r.startedAt)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Pane>
      </div>
    </div>
  );
}
