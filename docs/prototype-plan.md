# Prototype Plan: [Name] — Support Investigation Platform

> Working name is TBD. Use `[Name]` / `app` in code and UI until it's chosen. Keep the name in one config constant so it's easy to swap.

## 1. What we're building

[Name] is an AI investigation workspace for B2B SaaS support teams. It connects a company's help desk, help center, CRM and call recordings so a support specialist can get a reliable, sourced answer about any ticket, product question or customer account in one place. Every answer shows where it came from, says plainly when the docs don't cover something, and keeps product facts separate from what a customer was told. Along the way, [Name] finds where the help center falls short and drafts the missing or outdated articles in the company's voice, grounded in how real tickets were resolved. It also routes feature requests to the product team.

**Core loop:** answer the ticket → fix the docs so the ticket doesn't come back.

**Who uses it:** support specialists and customer success managers at mid-market B2B SaaS companies.

**What it is not (for now):** a customer-facing bot, a help desk replacement, or company-wide search.

## 2. Prototype goal

A working, demo-able web app that proves the two core halves:

1. **Answer the ticket:** enter a ticket ID → get a sourced investigation with account context and a customer-ready draft.
2. **Fix the docs:** see documentation gaps ranked by impact → generate a grounded article draft → review and approve it.

The prototype should run fully on **mock/seed data** first, then on one real stack (Freshdesk + HubSpot + Grain) behind the same interfaces.

Success = I can demo both halves end to end to a support lead in under 10 minutes.

## 3. Tech stack (suggested — adjust if there's a strong reason)

- **App:** Next.js (App Router) + TypeScript + Tailwind
- **DB:** Postgres via Supabase (or SQLite locally for speed) with Prisma or Drizzle
- **AI:** Anthropic Claude API with tool use. Model name in config (default to a current Sonnet-class model; allow an Opus-class model for investigations).
- **Auth:** simple email/magic-link or a single dev user for the prototype
- **Secrets:** `.env.local` only. Never commit keys. Provide `.env.example`.

## 4. Architecture

### 4.1 Connector layer (the most important design decision)

All external systems go behind **source-agnostic interfaces** so we can add Zendesk, Intercom, Salesforce, Gong, etc. later without touching the AI or UI.

```ts
interface HelpDeskConnector {
  getTicket(id: string): Promise<Ticket>;          // full thread incl. internal notes
  searchTickets(query: string, opts?): Promise<TicketSummary[]>; // similar resolved tickets
  addPrivateNote(ticketId: string, body: string): Promise<void>; // write, needs confirmation
}

interface KnowledgeBaseConnector {
  searchArticles(query: string): Promise<ArticleSummary[]>;
  getArticle(id: string): Promise<Article>;        // full body
  listArticles(): Promise<ArticleSummary[]>;
  createDraft(article: ArticleDraft): Promise<string>; // write, needs confirmation
  updateDraft(id: string, article: ArticleDraft): Promise<void>;
}

interface CrmConnector {
  findCompany(nameOrDomain: string): Promise<Company | null>;
  getAccount(companyId: string): Promise<Account>; // owner, lifecycle, deals, contacts, notes
}

interface CallConnector {
  listCalls(companyId: string, opts?): Promise<CallSummary[]>; // summaries + action items
  searchTranscripts(companyId: string, query: string): Promise<TranscriptHit[]>; // speaker, date, quote
}
```

Implement two adapters for each: `mock` (seed data) and the first real one (`freshdesk`, `freshdesk-kb`, `hubspot`, `grain`). Selection via config.

Later, consider a unified API provider (e.g. Merge, Nango) as another adapter rather than a rewrite.

### 4.2 AI layer

- One **investigation agent** that uses the connectors as tools (get ticket, search KB, get article, search similar tickets, get account, search transcripts).
- One **article drafting agent** that takes a gap + its source tickets/answers and writes a draft.
- All prompts live in `/prompts` as versioned files, not inline strings.
- Responses are **structured JSON** validated with Zod, then rendered. No free-form markdown parsing.

### 4.3 Data we store ourselves

- `investigations` (ticket id, input context, structured result, model, timestamps)
- `ratings` (helpful / not helpful + comment) → comments fed into future prompts as guidance
- `gaps` (type: missing | outdated | unclear | contradictory | product_gap; title; notes; linked tickets/questions; count; status: open | addressed | dismissed)
- `dismissed_gaps` (so they aren't re-flagged)
- `article_drafts` (gap id, draft body, sources, status: draft | approved | published)
- `settings` (brand voice guide, article template, connector config)

## 5. Features for the prototype

### 5.1 Ticket Investigator (must have)

Input: ticket ID, optional extra context, optional screenshots.

Output (structured):
- **Outcome:** one of `reply_ready | check_configuration | needs_clarification | escalate`
- **Issue summary**
- **Findings**, each with source citations
- **Troubleshooting checklist** (prioritized), when needed
- **Customer-ready draft**, only when evidence supports it
- **Account context** (owner, lifecycle, open deals, relevant call quotes with speaker/call/date)
- **Internal review:** sources used, confidence (high/medium/low), what's unknown

Actions: copy draft, follow-up chat on the same investigation, rate helpful/not helpful, post to ticket as private note (preview + confirm).

### 5.2 Ask (should have)

Chat for product and customer questions.
- No customer selected → answer from the help center with links, each source labeled **shareable** or **internal**.
- Customer selected → also use CRM + calls. Quote transcripts exactly. Keep product facts separate from "what the customer was told."
- Starter prompts: support brief, recent commitments, what's open with this account.

### 5.3 Docs Gaps + Article Drafting (must have)

- Gaps are detected automatically from investigations and Ask questions (the AI returns gap candidates as part of its structured output).
- Dashboard lists gaps ranked by how many tickets/questions hit them, with notes on why.
- For a gap: **Generate draft** → drafting agent writes the article using the brand voice guide + article template, grounded only in linked resolved tickets, specialist answers and existing docs. Every claim cites a source; unsupported claims are flagged, not invented.
- For outdated/contradictory articles: generate a proposed **edit** with a diff view.
- Review screen: edit, approve, then push to KB as a draft (confirm step). Mark gap addressed or dismiss it.

### 5.4 Feature requests (nice to have for prototype)

Product gaps appear in the same dashboard with product area and requesting customers. "Send to product" can be a stub (export JSON / copy) for now.

### 5.5 Feedback dashboard (nice to have)

Investigation/question counts, helpful rate, outcome distribution, active guidance comments.

## 6. Guardrails (non-negotiable, build in from day one)

- **Read-only by default.** Writes (private notes, KB drafts, feature requests) only after an explicit preview + confirm.
- **Every answer cites sources.** If the docs don't cover it, say so. Only call something unsupported when the docs say so.
- **Customer drafts never include** pricing, deal or renewal details, or information about other customers. Enforce with a post-generation check, not just the prompt.
- **Brand voice check** on every customer draft and article draft, against the configured voice guide.
- **Call search is keyword-based:** "no mention found" must be worded as "nothing found in the calls searched," never "this never happened."
- **No secrets or PII in logs.**

## 7. Seed / mock data

Create a realistic fake SaaS company ("Acme Field Ops" or similar) with:
- ~30 tickets (mix of how-to, config issues, bugs, feature asks), a few resolved similar ones
- ~15 help center articles, including 2 outdated and 1 contradictory
- ~5 customer accounts with owners, deals, contacts
- ~10 call transcripts with action items and at least one "promise" a customer was given

The demo should naturally surface at least 3 doc gaps and 2 feature requests.

## 8. Build phases

1. **Skeleton:** Next.js app, DB schema, connector interfaces, mock adapters, seed data, basic layout with three tabs (Investigate, Ask, Gaps).
2. **Investigator on mock data:** agent + tools, structured output, results UI, ratings.
3. **Gaps + article drafting on mock data:** gap capture, ranked dashboard, draft generation, review/approve flow, diff for edits.
4. **Ask tab** on mock data.
5. **Real connectors:** Freshdesk (tickets + KB), HubSpot, Grain adapters behind the same interfaces. Write actions behind confirm.
6. **Polish:** guardrail checks, feedback dashboard, light/dark mode, empty/error states.

Stop after each phase, run it, and summarize what works and what doesn't before moving on.

## 9. Evaluation (start simple)

- Keep a small set of ~10 resolved tickets with known correct answers.
- A script replays them through the investigator and reports outcome match + whether cited sources exist.
- Run it after prompt changes.

## 10. Out of scope for the prototype

Multi-tenant billing, SSO, SOC 2 work, customer-facing widgets, connectors beyond the first real set, mobile app.

## 11. Open questions (flag, don't block)

- Final product name
- Hosting choice for the demo
- Whether article drafts should publish to the help desk KB or to a separate docs inventory (e.g. Notion) first
- Pricing model (per seat vs outcome-based)

## 12. Working agreements for Claude Code

- Ask before adding major dependencies or changing the stack.
- Keep connectors, AI prompts and UI cleanly separated.
- Write small, typed modules; add tests for connector adapters and guardrail checks.
- Commit at the end of each phase with a clear message.
- Keep a `PROGRESS.md` updated with what's done, what's next, and known issues.
