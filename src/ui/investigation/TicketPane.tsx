"use client";

import { useState } from "react";
import type { Account, Ticket } from "@/domain";
import { relativeTime, shortDate } from "../format";
import { Pane } from "../Pane";
import { Tag } from "../Tag";

const STATUS_TONE = { open: "blue", pending: "orange", resolved: "green", closed: "gray" } as const;

function AccountDetails({ account }: { account: Account }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-4 rounded-lg border border-border-subtle bg-bg">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm">
        <span>
          <span className="font-semibold">{account.company.name}</span>
          <span className="text-muted"> · {account.plan} · {account.health.replace("_", " ")}</span>
        </span>
        <span className="text-xs text-link">{open ? "Hide account details" : "Show account details"}</span>
      </button>
      {open && (
        <div className="border-t border-border-subtle px-3 py-3 text-sm">
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            <dt className="text-muted">Owner</dt><dd>{account.owner ? `${account.owner.name} (${account.owner.role})` : "None"}</dd>
            <dt className="text-muted">Lifecycle</dt><dd>{account.lifecycle}</dd>
            {account.renewalDate && (<><dt className="text-muted">Renewal</dt><dd>{shortDate(account.renewalDate)}</dd></>)}
          </dl>
          {account.contacts.length > 0 && (
            <>
              <h4 className="meta mt-3">Contacts</h4>
              <ul className="mt-1 space-y-0.5">{account.contacts.map((c) => <li key={c.name}>{c.name}{c.title && <span className="text-muted"> · {c.title}</span>}</li>)}</ul>
            </>
          )}
          {account.deals.length > 0 && (
            <>
              <h4 className="meta mt-3">Deals</h4>
              <ul className="mt-1 space-y-0.5">
                {account.deals.map((d) => <li key={d.id}>{d.name} · {d.stage} · {d.amount.toLocaleString(undefined, { style: "currency", currency: d.currency, maximumFractionDigits: 0 })}</li>)}
              </ul>
            </>
          )}
          <p className="mt-3 rounded bg-warning-soft px-2 py-1 text-xs text-warning">Internal only. Don&apos;t share deal, renewal or owner details with the customer.</p>
        </div>
      )}
    </div>
  );
}

export function TicketPane({ ticket, account }: { ticket: Ticket | null; account: Account | null }) {
  if (!ticket)
    return (
      <Pane label="Ticket">
        <p className="px-2 py-10 text-center text-muted">The ticket couldn&apos;t be loaded from the help desk.</p>
      </Pane>
    );
  const automated = ticket.messages.filter((m) => m.author.kind === "system");
  const messages = ticket.messages.filter((m) => m.author.kind !== "system");
  return (
    <Pane label={`Ticket #${ticket.id}`} aria-label="Ticket" className="lg:sticky lg:top-[120px] lg:max-h-[calc(100vh-136px)] lg:overflow-y-auto">
      <h2 className="text-base font-semibold leading-6">{ticket.subject}</h2>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
        <Tag tone={STATUS_TONE[ticket.status]}>{ticket.status}</Tag>
        {ticket.priority !== "normal" && <Tag tone={ticket.priority === "low" ? "gray" : "red"}>{ticket.priority}</Tag>}
        <span>{ticket.requester.name} · opened {relativeTime(ticket.createdAt)}</span>
      </div>
      {account && <AccountDetails account={account} />}

      <ol className="mt-4 space-y-3">
        {messages.map((m) => {
          const internal = m.visibility === "internal";
          return (
            <li key={m.id} className={`rounded-lg border p-3 ${internal ? "border-inferred/30 bg-inferred-soft/50" : "border-border-subtle"}`}>
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-semibold text-text">{m.author.name}</span>
                {internal ? <Tag tone="orange">Internal note</Tag> : m.author.kind === "staff" ? <Tag tone="blue">Reply</Tag> : <Tag>Customer</Tag>}
                <span className="text-subtle">{relativeTime(m.createdAt)}</span>
              </div>
              <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed">{m.body}</p>
            </li>
          );
        })}
      </ol>
      {automated.length > 0 && <p className="mt-3 text-xs text-subtle">{automated.length} automated message{automated.length > 1 ? "s" : ""} hidden.</p>}
    </Pane>
  );
}
