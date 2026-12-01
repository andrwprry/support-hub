import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { listDraftsForGap, runStoredDraft, startDraftForGap } from "@/services/articles";
import { accountNames, getGap, mergeGaps, relatedArticles, setGapStatus } from "@/services/gaps";
import { relativeTime, shortDate } from "@/ui/format";
import { GAP_TYPE_LABEL, SeverityBadge } from "@/ui/gaps/labels";

export const dynamic = "force-dynamic";

async function changeStatus(formData: FormData) {
  "use server";
  const id = String(formData.get("id"));
  const status = String(formData.get("status"));
  if (status === "open" || status === "addressed" || status === "dismissed") setGapStatus(id, status);
  revalidatePath(`/gaps/${id}`);
}

async function merge(formData: FormData) {
  "use server";
  const target = String(formData.get("target"));
  mergeGaps(String(formData.get("source")), target);
  redirect(`/gaps/${target}`);
}

async function generateDraft(formData: FormData) {
  "use server";
  const id = startDraftForGap(String(formData.get("gapId")));
  after(() => runStoredDraft(id));
  redirect(`/articles/${id}`);
}

const DRAFT_STATUS = { drafting: "drafting", failed: "failed", draft: "in review", approved: "approved", published: "sent to help center" } as const;

const ORIGIN_LABEL = { investigation: "Investigation", history: "Demo history", manual: "Added manually" } as const;

export default async function GapPage({ params }: { params: Promise<{ id: string }> }) {
  const data = getGap((await params).id);
  if (!data) notFound();
  if (data.mergedInto) redirect(`/gaps/${data.mergedInto}`);
  const { gap, summary, links, suggestions } = data;
  const [articles, names] = await Promise.all([relatedArticles(gap.relatedArticleIds), accountNames()]);
  const isDocs = gap.type !== "product_gap";
  const drafts = isDocs ? listDraftsForGap(gap.id) : [];

  return (
    <div className="space-y-4">
      <div>
        <Link href={`/gaps?kind=${isDocs ? "docs" : "product"}`} className="text-xs text-muted hover:text-text">← {isDocs ? "Documentation gaps" : "Feature requests"}</Link>
        <h1 className="mt-1 text-2xl font-semibold leading-8">{gap.title}</h1>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
          <span>{GAP_TYPE_LABEL[gap.type]}</span>
          {gap.productArea && <span>· {gap.productArea}</span>}
          <SeverityBadge severity={gap.severity} />
          <span className="capitalize">· {gap.status}</span>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <section className="rounded-xl border border-border bg-surface p-4">
            <h2 className="font-semibold">Why this is a gap</h2>
            <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed">{gap.notes || "No notes."}</p>
            <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
              <div><dt className="inline text-muted">Tickets </dt><dd className="inline font-medium">{summary.tickets}</dd></div>
              <div><dt className="inline text-muted">Customers </dt><dd className="inline font-medium">{summary.accounts}</dd></div>
              <div><dt className="inline text-muted">Last seen </dt><dd className="inline">{relativeTime(summary.lastSeenAt)}</dd></div>
              <div><dt className="inline text-muted">Impact </dt><dd className="inline font-mono">{summary.score}</dd></div>
            </dl>
          </section>

          <section className="rounded-xl border border-border bg-surface p-4">
            <h2 className="font-semibold">Tickets</h2>
            <ul className="mt-2 divide-y divide-border">
              {links.map((l) => (
                <li key={l.id} className="py-2 text-sm">
                  <div className="flex flex-wrap justify-between gap-2">
                    <span><span className="font-mono text-xs text-muted">{l.ticketId}</span> {l.ticketSubject}</span>
                    <span className="text-xs text-muted">
                      {l.accountId ? names[l.accountId] ?? l.accountId : "No account"} · {ORIGIN_LABEL[l.origin]} · {shortDate(l.createdAt)}
                    </span>
                  </div>
                  {l.investigationId && <Link href={`/investigate/${l.investigationId}`} className="text-xs text-link hover:underline">Open investigation</Link>}
                </li>
              ))}
            </ul>
            {links.some((l) => l.origin === "history") && (
              <p className="mt-2 text-xs text-muted">&quot;Demo history&quot; links stand in for investigations from before this demo started.</p>
            )}
          </section>
        </div>

        <div className="space-y-4">
          {isDocs && (
            <section className="rounded-xl border border-border bg-surface p-4">
              <h2 className="text-sm font-semibold">Fix it</h2>
              <p className="mt-1 text-sm text-muted">
                Draft {gap.type === "missing" ? "a new article" : "a corrected version of the article"} from how these tickets were resolved. Every claim is checked against its source, and nothing reaches the help center until you approve it.
              </p>
              <form action={generateDraft} className="mt-3">
                <input type="hidden" name="gapId" value={gap.id} />
                <button className="inline-flex h-8 items-center justify-center whitespace-nowrap rounded-md bg-accent px-3 text-sm font-semibold text-accent-text hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-hover disabled:text-subtle">Generate article draft</button>
              </form>
              {drafts.length > 0 && (
                <ul className="mt-3 space-y-1 text-sm">
                  {drafts.map((d) => (
                    <li key={d.id}>
                      <Link href={`/articles/${d.id}`} className="text-link hover:underline">{d.mode === "edit" ? "Edit" : "New article"}</Link>
                      <span className="text-xs text-muted"> · {DRAFT_STATUS[d.status]} · {relativeTime(d.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <section className="rounded-xl border border-border bg-surface p-4">
            <h2 className="text-sm font-semibold">Status</h2>
            <div className="mt-2 flex flex-wrap gap-2">
              {(["open", "addressed", "dismissed"] as const).filter((s) => s !== gap.status).map((s) => (
                <form key={s} action={changeStatus}>
                  <input type="hidden" name="id" value={gap.id} />
                  <input type="hidden" name="status" value={s} />
                  <button className="inline-flex h-6 items-center whitespace-nowrap rounded-md bg-hover px-2 text-xs font-semibold text-text shadow-[inset_0_0_0_1px_var(--gray-30)] hover:bg-border-subtle">
                    {s === "open" ? "Reopen" : s === "addressed" ? "Mark addressed" : "Dismiss"}
                  </button>
                </form>
              ))}
            </div>
            {gap.status === "dismissed" && <p className="mt-2 text-xs text-muted">Dismissed gaps keep collecting matching tickets but aren&apos;t shown as open.</p>}
          </section>

          {articles.length > 0 && (
            <section className="rounded-xl border border-border bg-surface p-4">
              <h2 className="text-sm font-semibold">Related articles</h2>
              <ul className="mt-2 space-y-1.5 text-sm">
                {articles.map((a) => (
                  <li key={a.id}>
                    {a.url ? <a href={a.url} target="_blank" rel="noreferrer noopener" className="text-link hover:underline">{a.title}</a> : a.title}
                    <div className="text-xs text-muted">{a.visibility}{a.updatedAt && ` · updated ${shortDate(a.updatedAt)}`}</div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {suggestions.length > 0 && (
            <section className="rounded-xl border border-border bg-surface p-4">
              <h2 className="text-sm font-semibold">Possibly the same gap</h2>
              <ul className="mt-2 space-y-2 text-sm">
                {suggestions.map((s) => (
                  <li key={s.id} className="flex items-start justify-between gap-2">
                    <Link href={`/gaps/${s.id}`} className="hover:text-accent">{s.title}</Link>
                    <form action={merge}>
                      <input type="hidden" name="source" value={s.id} />
                      <input type="hidden" name="target" value={gap.id} />
                      <button className="shrink-0 inline-flex h-6 items-center whitespace-nowrap rounded-md bg-hover px-2 text-xs font-semibold text-text shadow-[inset_0_0_0_1px_var(--gray-30)] hover:bg-border-subtle">Merge here</button>
                    </form>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
