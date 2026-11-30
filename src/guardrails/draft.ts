/**
 * Post-generation checks on customer drafts (Stage 2 §6.1, threats T3/T4). Deterministic: they
 * run in code on every draft, whatever the model was told. A secondary model check (Haiku) is
 * added once the real API is connected.
 */
import type { Account, DraftFlag, Finding } from "@/domain";
import { checkBrandVoice } from "./brand-voice";

export interface DraftCheckInput {
  body: string;
  reliesOn: string[];
  findings: Finding[];
  account: Account | null;
  /** Names and domains of every other customer (app code supplies these, never the model). */
  otherAccounts: { name: string; domain: string }[];
  requesterEmail?: string;
  ticketId: string;
  /** URL prefixes customers may be sent to (public help center). */
  allowedLinkPrefixes: string[];
  /** URLs of sources marked internal; never allowed in a draft. */
  internalUrls: string[];
}

const excerpt = (body: string, index: number) => body.slice(Math.max(0, index - 40), index + 60).replace(/\s+/g, " ").trim();
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function amountPatterns(amount: number): RegExp[] {
  const plain = String(Math.round(amount));
  const grouped = Math.round(amount).toLocaleString("en-US");
  return [...new Set([plain, grouped])].filter((s) => s.length >= 3).map((s) => new RegExp(`(?<![\\d.])${esc(s)}(?![\\d])`));
}

export function checkDraft(i: DraftCheckInput): DraftFlag[] {
  const flags: DraftFlag[] = [];
  const add = (f: DraftFlag) => flags.push(f);
  const body = i.body;

  // Pricing and deal values from the account.
  for (const d of i.account?.deals ?? [])
    for (const re of amountPatterns(d.amount)) {
      const m = re.exec(body);
      if (m) add({ kind: "pricing_or_deal", severity: "block", message: "Contains a deal value from the CRM.", excerpt: excerpt(body, m.index) });
    }
  const currency = /[$€£]\s?\d[\d,]*(?:\.\d+)?|\b\d[\d,]*(?:\.\d+)?\s?(?:USD|EUR|GBP|dollars)\b/i.exec(body);
  if (currency) add({ kind: "pricing_or_deal", severity: "block", message: "Mentions a monetary amount. Pricing goes through the account owner.", excerpt: excerpt(body, currency.index) });

  const commercial = /\b(credits?|refunds?|discounts?|renewals?|contract value|waive[ds]?)\b/i.exec(body);
  if (commercial) add({ kind: "commercial_term", severity: "block", message: `Mentions "${commercial[0]}". Commercial commitments go through the account owner.`, excerpt: excerpt(body, commercial.index) });

  // Other customers.
  for (const o of i.otherAccounts) {
    for (const needle of [o.name, o.domain]) {
      const m = new RegExp(`\\b${esc(needle)}\\b`, "i").exec(body);
      if (m) add({ kind: "other_customer", severity: "block", message: `Mentions another customer (${o.name}).`, excerpt: excerpt(body, m.index) });
    }
  }

  // Emails other than the requester's.
  for (const m of body.matchAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi))
    if (m[0].toLowerCase() !== i.requesterEmail?.toLowerCase())
      add({ kind: "foreign_email", severity: "block", message: "Contains an email address that isn't the requester's.", excerpt: m[0] });

  // Links: internal sources never; everything else must be on the allowlist.
  for (const m of body.matchAll(/https?:\/\/[^\s)>\]"']+/gi)) {
    const url = m[0].replace(/[.,;:]+$/, "");
    if (i.internalUrls.some((u) => url.startsWith(u))) add({ kind: "internal_link", severity: "block", message: "Links to an internal article.", excerpt: url });
    else if (!i.allowedLinkPrefixes.some((p) => url.startsWith(p))) add({ kind: "link_not_allowed", severity: "block", message: "Links outside the public help center.", excerpt: url });
  }

  // References to other tickets (internal identifiers, other customers' issues).
  for (const m of body.matchAll(/\b[A-Z]{2,5}-\d{3,6}\b/g))
    if (m[0] !== i.ticketId) add({ kind: "internal_reference", severity: "warn", message: `Refers to ${m[0]}, which the customer may not be able to see.`, excerpt: m[0] });

  // Draft relies on AI interpretation.
  const inferred = i.reliesOn.map((id) => i.findings.find((f) => f.id === id)).filter((f) => f?.evidenceType === "inferred");
  if (inferred.length)
    add({ kind: "relies_on_inference", severity: "warn", message: `This draft relies on ${inferred.length} AI interpretation${inferred.length > 1 ? "s" : ""}. Verify before sending.` });

  flags.push(...checkBrandVoice(body));
  return dedupe(flags);
}

function dedupe(flags: DraftFlag[]): DraftFlag[] {
  const seen = new Set<string>();
  return flags.filter((f) => {
    const k = `${f.kind}|${f.excerpt ?? f.message}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export const hasBlockingFlags = (flags: DraftFlag[]) => flags.some((f) => f.severity === "block");
