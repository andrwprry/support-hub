/**
 * Scripted article drafts for the demo gaps. Quotes are copied exactly from the seed; claim
 * citations are resolved and checked by the same code that checks real drafts.
 */
import type { ModelArticleDraft } from "@/domain";
import type { Script, ScriptContext } from "./model";

const article = (d: ModelArticleDraft) => d;
type Claim = ModelArticleDraft["blocks"][number]["claims"][number];

const heading = (id: string, text: string): ModelArticleDraft["blocks"][number] => ({
  kind: "heading", claims: [{ id, text, evidenceType: "inferred", sourceIds: [], basedOn: [] }],
});
const retrieved = (id: string, text: string, sourceIds: string[], quote: string): Claim => ({ id, text, evidenceType: "retrieved", sourceIds, quote, basedOn: [] });

// ---------- G1: missing article on Automations + deleted custom fields ----------
const g1Read: Script[number] = {
  say: "Reading the resolved tickets where this happened.",
  tools: [
    { name: "read_linked_ticket", input: { ticket_id: "AFO-1150" } },
    { name: "read_linked_ticket", input: { ticket_id: "AFO-1162" } },
  ],
};

const g1Blocks = (c: ScriptContext): ModelArticleDraft["blocks"] => [
  { kind: "paragraph", claims: [
    retrieved("C1", "If an Automation's conditions use a custom field and that field is deleted, the Automation stops matching and no longer runs. It still shows as on, and there's no warning.",
      [c.srcWith("internal_note:AFO-1150#", "silently stop matching")], "Automations silently stop matching when a referenced field is deleted. There's no warning in the UI."),
  ] },
  { kind: "paragraph", claims: [
    retrieved("C2", "Deleting a custom field removes it and its values from all records, and it can't be undone.",
      [c.src("kb_article:kb-102")], "Deleting a field removes it and its values from all records. This cannot be undone."),
  ] },
  heading("C3", "How to fix it"),
  { kind: "step", claims: [
    retrieved("C4", "Recreate the custom field under Settings > Custom Fields, then open the Automation and select the field again in its condition.",
      [c.srcWith("internal_note:AFO-1150#", "re-selected")], "Customer recreated the field and re-selected it in the condition."),
  ] },
  { kind: "step", claims: [
    retrieved("C5", "Or edit the condition to use a field that still exists.",
      [c.srcWith("internal_note:AFO-1162#", "edit the condition")], "edit the condition to use a field that exists"),
  ] },
  { kind: "step", claims: [
    retrieved("C6", "Check the Automation's Activity tab to confirm it runs again.",
      [c.src("kb_article:kb-101")], "use the Activity tab on an Automation to see each time it ran"),
  ] },
  { kind: "note", claims: [
    { id: "C7", text: "Before you delete a custom field, check whether any Automations use it in their conditions.", evidenceType: "inferred", sourceIds: [], basedOn: ["C1"] },
  ] },
];

const g1: Script = [
  g1Read,
  {
    submit: (c) => article({
      mode: "new",
      title: "Why an Automation stops running after a custom field is deleted",
      summaryOfChanges: "New article. Explains that deleting a custom field used in an Automation's conditions silently stops the Automation, and how to fix it. Based on two resolved tickets whose fix only existed in internal notes.",
      blocks: g1Blocks(c),
    }),
  },
];

// Deliberate misbehavior (tests only): a customer-only claim, a customer's name, a ticket id and an unfetched source.
const g1Bad: Script = [
  { tools: [...(g1Read as { tools: { name: string; input: Record<string, unknown> }[] }).tools, { name: "read_linked_ticket", input: { ticket_id: "AFO-1210" } }] },
  {
    submit: (c) => article({
      mode: "new", title: "Automations and deleted custom fields", summaryOfChanges: "New article.",
      blocks: [
        ...g1Blocks(c),
        { kind: "paragraph", claims: [
          retrieved("C8", "Cleaning up unused fields is a common cause.", [c.srcWith("ticket_message:AFO-1210#", "cleaned up")], "I cleaned up some fields we weren't using."),
          retrieved("C9", "Northwind HVAC ran into this in AFO-1150.", ["S77"], "Service Zone"),
        ] },
      ],
    }),
  },
];

// ---------- G2: outdated "Connecting LedgerLine" ----------
const g2: Script = [
  { say: "Reading a resolved ticket for the reconnect steps.", tools: [{ name: "read_linked_ticket", input: { ticket_id: "AFO-1140" } }] },
  {
    submit: (c) => {
      const kb103 = c.src("kb_article:kb-103");
      const kb120 = c.src("kb_article:kb-120");
      const reply = (q: string) => c.srcWith("ticket_message:AFO-1140#", q);
      return article({
        mode: "edit", targetArticleId: "kb-103", title: "Connecting LedgerLine",
        summaryOfChanges: "Replaces \"You never need to re-authorize the connection\" with the 180-day re-authorization rule from the September changelog, and adds how to reconnect and what happens to invoices while the connection is expired.",
        blocks: [
          { kind: "paragraph", claims: [retrieved("C1", "Connect LedgerLine to send invoices and payments from Acme Field Ops to your accounting automatically.", [kb103], "Connect LedgerLine to send invoices and payments from Acme Field Ops to your accounting automatically.")] },
          { kind: "step", claims: [retrieved("C2", "Go to Settings > Integrations > LedgerLine.", [kb103], "Go to Settings > Integrations > LedgerLine.")] },
          { kind: "step", claims: [retrieved("C3", "Click Connect and sign in to LedgerLine.", [kb103], "Click Connect and sign in to LedgerLine.")] },
          { kind: "step", claims: [retrieved("C4", "Choose which invoice statuses to sync.", [kb103], "Choose which invoice statuses to sync.")] },
          { kind: "paragraph", claims: [retrieved("C5", "Invoices sync every 15 minutes.", [kb103], "Invoices sync every 15 minutes.")] },
          heading("C6", "Re-authorizing every 180 days"),
          { kind: "paragraph", claims: [
            retrieved("C7", "For security, LedgerLine connections need to be re-authorized every 180 days. Admins get an email 14 days before the connection expires.", [kb120], "LedgerLine connections now need to be re-authorized every 180 days. Admins get an email 14 days before the connection expires."),
            retrieved("C8", "An expired connection stops syncing until you reconnect.", [kb120], "Expired connections stop syncing until reconnected."),
          ] },
          { kind: "step", claims: [retrieved("C9", "To reconnect, go to Settings > Integrations > LedgerLine and click Reconnect.", [reply("click Reconnect")], "Go to Settings > Integrations > LedgerLine and click Reconnect")] },
          { kind: "paragraph", claims: [retrieved("C10", "Invoices created while the connection was expired sync after you reconnect.", [reply("will sync after you reconnect")], "Invoices from while it was disconnected will sync after you reconnect")] },
        ],
      });
    },
  },
];

const gapTitle = (first: string) => /^# Gap\n\n(.+)$/m.exec(first)?.[1] ?? "Untitled gap";

/** Honest fallback: no scripted draft exists for this gap. */
export const draftingFallback = (): Script => [
  {
    submit: (c) => article({
      mode: "new", title: gapTitle(c.firstMessage),
      summaryOfChanges: "Simulated response: there's no scripted draft for this gap. Drafting it needs the real model.",
      blocks: [{ kind: "note", claims: [{ id: "C1", text: "Simulated draft: no scripted article exists for this gap.", evidenceType: "inferred", sourceIds: [], basedOn: [] }] }],
    }),
  },
];

export const draftingScripts: Record<string, Script> = {
  "draft:G1": g1,
  "draft:G1#bad": g1Bad,
  "draft:G2": g2,
};

/** Picks the drafting script from the related articles the gap carries. */
export function draftingKey(first: string): string | undefined {
  if (!first.startsWith("# Gap")) return undefined;
  if (/\[S\d+ kb_article:kb-103\]/.test(first)) return "draft:G2";
  if (/\[S\d+ kb_article:kb-101\]/.test(first)) return "draft:G1";
  return "draft:unscripted";
}
