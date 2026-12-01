import { revalidatePath } from "next/cache";
import { listGuidance, setGuidanceActive } from "@/services/feedback";
import { recentActions } from "@/services/actions";
import { isSimulated } from "@/services/investigations";
import { relativeTime } from "@/ui/format";

export const dynamic = "force-dynamic";

async function toggleGuidance(formData: FormData) {
  "use server";
  setGuidanceActive(String(formData.get("id")), formData.get("active") === "true");
  revalidatePath("/settings");
}

export default function SettingsPage() {
  const guidance = listGuidance();
  const actions = recentActions();
  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-border bg-surface p-5">
        <h1 className="text-2xl font-semibold leading-8">Settings</h1>
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted">Model</dt>
          <dd>{isSimulated() ? "Simulated (scripted responses, no API connected)" : "Live model"}</dd>
          <dt className="text-muted">Connectors</dt>
          <dd>Mock help desk, help center, CRM and calls (Acme Field Ops demo data)</dd>
          <dt className="text-muted">Brand voice</dt>
          <dd>Fixed guide (prompts/brand-voice.md); configurable in a later phase</dd>
        </dl>
      </section>

      <section className="rounded-xl border border-border bg-surface p-5">
        <h2 className="font-semibold">Guidance from specialists</h2>
        <p className="mt-1 text-sm text-muted">
          Corrections and &quot;not helpful&quot; comments become guidance added to future investigations. Turn off anything that&apos;s wrong or out of date. The 20 most recent active items are used.
        </p>
        {guidance.length === 0 ? (
          <p className="mt-3 text-sm text-muted">No guidance yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {guidance.map((g) => (
              <li key={g.id} className="flex items-start justify-between gap-3 py-2">
                <div className={`text-sm ${g.active ? "" : "text-muted line-through"}`}>
                  {g.text}
                  <div className="text-xs text-muted no-underline">{relativeTime(g.createdAt)}</div>
                </div>
                <form action={toggleGuidance}>
                  <input type="hidden" name="id" value={g.id} />
                  <input type="hidden" name="active" value={String(!g.active)} />
                  <button className="shrink-0 inline-flex h-6 items-center whitespace-nowrap rounded-md bg-hover px-2 text-xs font-semibold text-text shadow-[inset_0_0_0_1px_var(--gray-30)] hover:bg-border-subtle">{g.active ? "Turn off" : "Turn on"}</button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-border bg-surface p-5">
        <h2 className="font-semibold">Actions log</h2>
        <p className="mt-1 text-sm text-muted">Every external write, confirmed by a person.</p>
        {actions.length === 0 ? (
          <p className="mt-3 text-sm text-muted">Nothing has been posted.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border text-sm">
            {actions.map((a) => (
              <li key={a.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>{a.destination}</span>
                <span className={`text-xs ${a.status === "failed" ? "text-warning" : "text-muted"}`}>{a.status} · {relativeTime(a.committedAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
