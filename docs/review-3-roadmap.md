# Review Stage 3: Roadmap and Next Phase

Builds on `docs/review-1-alignment.md` and `docs/review-2-architecture.md` (both approved).

**How estimates work here:** they are in *focused build days* for one developer working with Claude Code, given as ranges. They are rough. The largest source of variance isn't writing code but tuning AI quality (prompts, eval failures, edge cases in the seed data). That time is spread across the phases rather than listed separately, which is why the ranges are wide.

---

## 1. Evaluation of strategy §10

**What §10 gets right**
- Priority 1 covers both halves of the demo, plus the things that are hard to retrofit: retrieved/inferred labels, the eval harness, cost logging and approval workflows.
- Ask, follow-up conversations and analytics are correctly kept out of P1.
- Configuration editing is correctly kept out of scope entirely.

**What should change**

| # | Change | Reason |
|---|---|---|
| 1 | **Move the mock Application Intelligence demo into the pre-demo build.** The real design-partner adapter stays in P2. | Your Stage 1 decision. |
| 2 | **Add gap merging to P1.** | Ranking gaps by frequency depends on it (Stage 1 §3.7). |
| 3 | **Add the confirmed-write framework and timing capture to P1 explicitly.** | Approval workflows and ROI measurement both depend on them, and they are cheap if built early. |
| 4 | **Add "Pilot readiness" as the first item of P2.** | §10 has no step between "demo on mock data" and "design partners use it with real data". That step requires real auth, hosted storage, secret handling, retention and redaction (Stage 2 §6–7). Without it, a pilot can't legally or safely start. |
| 5 | **Add "First real connectors, chosen per design partner" to P2, above Ask.** | It's missing from §10. Strategy §15 says real workflows come right after design partners are found, and real connectors are the critical path to a pilot. Ask is not. |
| 6 | **Order P2 by what a pilot needs.** Pilot readiness → connectors → Application Intelligence with one partner → follow-ups → everything else. | §10 lists P2 without an order. |
| 7 | **Run a non-engineering track alongside the build.** Competitive review, interview guide with pricing tests, data-handling doc, pilot agreement and DPA, ROI baseline method. | Strategy §15 makes validation the goal. These take weeks of calendar time, so they should start before the demo is finished. |

P3 stays as written. Don't estimate it now. Revisit after the pilots.

---

## 2. Updated roadmap

### Pre-demo build (Priority 1 + mock Application Intelligence)

| Phase | Contents | Estimate (days) |
|---|---|---|
| **0. Foundations** | Next.js app, Tailwind theme tokens, Drizzle schema (with `tenantId`), domain Zod schemas, Reader/Writer interfaces, mock adapters with contract tests, the call log (`llm_calls`, `tool_calls`), LLM wrapper with cost calculation, ESLint import boundaries, Vitest, `.env.example` | 2–3 |
| **0b. Seed data** | Acme Field Ops: ~30 tickets, ~15 articles (2 outdated, 1 contradictory), ~5 accounts, ~10 transcripts with commitments, all consistent with each other and with the planted gaps and configuration scenarios | 2–3 |
| **1. Investigator** | Prefetch, scoped tools, source registry, agent loop with limits, citation resolution, confidence cap, draft guardrails (pricing/deal values, other accounts, emails, links), results UI with From source / AI interpretation labels, sources searched, commitments panel, configuration "not connected" state, timing capture | 6–9 |
| **1b. Eval harness** | Runner, ~10 normal cases, ~5 injection cases, guardrail cases, a report (outcome match, citation status, over-claim rate, cost per case). Built straight after the first working investigation, before prompt tuning. | 2–3 |
| **1c. Feedback and confirmed writes** | Helpful/not-helpful, per-finding corrections, active guidance list; the preview → token → commit framework, action log, "Post private note" against the mock Writer | 2–3 |
| **2. Gaps and articles** | Gap candidates from investigations, merging (automatic suggestion plus manual merge), ranked dashboard (tickets, accounts, severity), drafting agent producing claims, article guardrails (unsupported and customer-only claims), review UI with diff for edits, approve → mock KB draft, address or dismiss | 7–10 |
| **3. Mock Application Intelligence (REST)** | Mock app data and REST routes, mapping engine with tests (paths, transforms, field allowlist, secret denylist, GET-only), generic adapter, account matching, scoped `app_*` tools, configuration UI section, eval cases (5 scenarios plus the red herring) | 5–7 |
| **3b. MCP transport** | Mock MCP server over the same data, MCP transport, `.mcp.yaml` mapping, demo switch between REST and MCP, test that MCP tool descriptions are never passed to the agent | 2–3 |
| **4. Demo readiness** | Empty, loading and error states, dark mode check, a simple cost/time/rating report page, hosted demo (Supabase + a host), a scripted 10-minute run-through rehearsed against the eval | 3–4 |
| | **Total** | **31–45 days (about 6–9 weeks)** |

**Proposed 10-minute demo**
1. **Investigation, 4 min:** a ticket with a commitment made on a call, then the draft with guardrails passing.
2. **Configuration, 3 min:** the deleted-field workflow ticket, then switching the transport to MCP to show the same investigation.
3. **Docs, 3 min:** the gap dashboard, then the generated article with claim-level sources, then approval.

### Priority 2: in order, after the demo

| # | Item | Estimate (days) | Notes |
|---|---|---|---|
| 1 | **Pilot readiness:** magic-link auth, hosted Postgres with provider encryption, per-tenant secret storage, retention job, PII removal from similar tickets, role check (specialist/admin), data-handling doc finalized | 5–8 | Has to be done before any real customer data. |
| 2 | **First real connectors** (whichever help desk, KB, CRM and calls tools design partners use) | 4–7 per system | Depends heavily on the quality of each API. The contract tests from phase 0 apply to each. Similar-ticket search quality on real data may need embeddings (+2–4 days, needs your approval). |
| 3 | **Application Intelligence with one design partner** | 3–6 | Mostly writing and reviewing a mapping file. This is where the "configure, not code" claim is proven. Add their security review and a read-only credential. |
| 4 | Follow-up investigation conversations | 3–4 | |
| 5 | Ask interface | 4–6 | Reuses the registry, citations and guardrails. |
| 6 | Feature request identification | 2–3 | `product_gap` already captured; needs a view plus export. |
| 7 | Basic recurring issue analytics | 3–4 | |
| 8 | Knowledge verification status | 2–3 | |
| 9 | Brand voice and template configuration | 2–3 | |

### Priority 3
As in strategy §10. Not estimated.

### Non-engineering track (alongside phases 1–4)

| Item | Who | Notes |
|---|---|---|
| Competitive review: Pylon and DevRev first, then the others | I can draft it (1–2 days of research) | Needed before positioning copy and interviews. |
| Interview guide for 15–20 support leaders, including pricing tests | You, with my help drafting | Test the $299/$599/$999 tiers *and* higher anchors. |
| `docs/data-handling.md` | I can draft it; you review | Includes the model provider's current terms. |
| Pilot agreement and DPA, covering end-customer data | You, with a lawyer | Takes the longest calendar time. Start early. |
| ROI baseline method for pilots | Draft together | For example, two weeks of baseline timing, or a self-reported estimate per investigation. |

---

## 3. Risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| Investigation quality takes longer to tune than to build | High | Eval in phase 1b, before tuning. Fixed eval set. Track over-claim rate. |
| Seed data feels fake, so the demo doesn't convince | Medium | You review the seed story before it's written (§4). Use realistic support language. |
| Gap merging is noisy | Medium | Suggest merges and let a person confirm them. Manual merge always available. |
| Cost per investigation too high for the lower tiers | Medium | Cost tracked from phase 0. Model per step set in config. Measure before pricing interviews. |
| The three-part demo goes over 10 minutes | Medium | Script and rehearse it in phase 4. The configuration part can be skipped when needed. |
| Scope creep from demo feedback | High | Feedback goes into the P2 list. Nothing is added to the pre-demo build without your approval. |
| Work lost because this container is temporary | **High if not addressed** | Needs a git repository now; see §5. |

---

## 4. Proposed next development phase: Phase 0 + 0b (4–6 days)

### Step 1: Seed story outline, for your review before anything is written (about half a day)
A one-page `docs/seed-story.md` covering:
- What Acme Field Ops sells.
- The 5 accounts (size, plan, owner, health, one notable commitment each).
- The planted documentation gaps (at least 3) and feature requests (at least 2).
- The 6 configuration scenarios.
- The demo tickets.

You know what real support tickets look like, so a short review here makes the seed data far more convincing.

### Step 2: Foundations
Deliverables:
- The app runs locally with three tabs (Investigate, Gaps, a placeholder for Settings). Ask is left out per Stage 1.
- The Drizzle schema covers investigations, findings (as JSON), ratings, gaps, article drafts, `llm_calls`, `tool_calls`, `action_log` and previews, with `tenantId` on every table.
- Zod schemas from Stage 2 §4, with unit tests for the `superRefine` rules.
- Reader/Writer interfaces for all five connector kinds, including the `ApplicationReader` interface (no adapter yet).
- Mock adapters for the help desk, KB, CRM and calls, with shared contract tests.
- An LLM wrapper that records every call with tokens and cost. Prices live in config.
- Import-boundary lint rules, `.env.example`, `PROGRESS.md` updated, committed and pushed.

Acceptance criteria:
- `npm test` passes.
- The lint boundaries fail when a deliberately bad import is added.
- The seed loads into SQLite.
- A test script calls each mock Reader and gets `ToolResult`s with sources.

### Step 3: Seed data
Write it from the approved outline. Check that every planted gap, commitment and configuration scenario can be traced to specific records.

No AI investigation runs in this phase. The Investigator is Phase 1, which I'd start after you've reviewed Phase 0.

---

## 5. Needed before Phase 0 starts

1. **A git repository.** This session runs in a temporary cloud container, and nothing is saved unless it's pushed. Either create an empty GitHub repository and tell me its name (owner/repo) so I can attach it, or let me know if you want it under a particular account or organization. Everything so far (`docs/`, `PROGRESS.md`) would be the first commit.
2. **An Anthropic API key**, only from Phase 1 onwards. When the time comes I'll ask for it through the secure credential form, never in chat.
3. **Approval of this roadmap** and of starting with the seed story outline.

---

## Approval (2026-11-30)

Stage 3 approved. Next step: `docs/seed-story.md` for review, then Phase 0. Repository: `andrwprry/support-hub`.
