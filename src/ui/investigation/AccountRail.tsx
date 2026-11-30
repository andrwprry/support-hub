import type { Account, Finding } from "@/domain";
import { shortDate } from "../format";

export function AccountRail({ account, commitments }: { account: Account | null; commitments: Finding[] }) {
  return (
    <aside className="space-y-4">
      {commitments.length > 0 && (
        <section className="rounded-lg border border-inferred bg-surface p-4">
          <h2 className="text-sm font-semibold">Commitments made to this customer</h2>
          <ul className="mt-2 space-y-2">
            {commitments.map((c) => (
              <li key={c.id} className="text-sm">
                {c.quote ? <span>“{c.quote}”</span> : c.statement}
                <div className="text-xs text-muted">{c.sources[0]?.title}{" "}<a href={`#finding-${c.id}`} className="font-mono underline decoration-dotted">{c.id}</a></div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="rounded-lg border border-border bg-surface p-4">
        <h2 className="text-sm font-semibold">Account</h2>
        {!account ? <p className="mt-2 text-sm text-muted">No CRM account is linked to this ticket.</p> : (
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-muted">Company</dt><dd>{account.company.name}</dd>
            <dt className="text-muted">Plan</dt><dd>{account.plan}</dd>
            <dt className="text-muted">Health</dt><dd className={account.health === "at_risk" ? "text-warning" : ""}>{account.health.replace("_", " ")}</dd>
            <dt className="text-muted">Owner</dt><dd>{account.owner ? `${account.owner.name} (${account.owner.role})` : "None"}</dd>
            {account.renewalDate && (<><dt className="text-muted">Renewal</dt><dd>{shortDate(account.renewalDate)}</dd></>)}
          </dl>
        )}
        {account && account.contacts.length > 0 && (
          <>
            <h3 className="mt-3 text-xs font-semibold uppercase tracking-wide text-muted">Contacts</h3>
            <ul className="mt-1 space-y-0.5 text-sm">{account.contacts.map((c) => <li key={c.name}>{c.name}{c.title && <span className="text-muted"> · {c.title}</span>}</li>)}</ul>
          </>
        )}
        {account && account.deals.length > 0 && (
          <>
            <h3 className="mt-3 text-xs font-semibold uppercase tracking-wide text-muted">Deals <span className="normal-case">(internal, never in drafts)</span></h3>
            <ul className="mt-1 space-y-0.5 text-sm">
              {account.deals.map((d) => <li key={d.id}>{d.name} · {d.stage} · {d.amount.toLocaleString(undefined, { style: "currency", currency: d.currency, maximumFractionDigits: 0 })}</li>)}
            </ul>
          </>
        )}
        <p className="mt-3 text-xs text-muted">From the CRM record, shown as retrieved.</p>
      </section>
    </aside>
  );
}
