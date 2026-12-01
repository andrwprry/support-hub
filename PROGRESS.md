# PROGRESS

## Status
**Direction change (Dec 1):** this tool is now **ATLAS**, built to replace the ATLAS prototype at Scoop, with real Scoop data to test on. It may grow into a broader product later. It uses the Scoop Design System colours.

Phases 1 and 2 **done**: the Investigator, eval harness, feedback and confirmed writes, plus gaps and grounded article drafting. Everything runs on the scripted model (no Anthropic API connected, by your choice). Next: Phase 3 (mock Application Intelligence).

## Done
- Strategy review, Stages 1–3: `docs/review-*.md`, all approved. Seed story approved (`docs/seed-story.md`).
- **Phase 0, foundations:** app shell, domain schemas, Reader/Writer connectors, mock adapters with contract tests, Drizzle schema, call log, LLM wrapper with cost, ESLint layer boundaries.
- **Phase 0b, Acme Field Ops seed** (`src/seed/acme`): 5 accounts, 20 articles, 36 tickets, 10 call transcripts. Every planted gap, commitment, feature request and injection is traced to records by tests.
- **Scripted model** (`src/ai/scripted`, `LLM_PROVIDER=mock`, the default)
  - Plays back hand-written investigations for AFO-1201 (SSO), AFO-1202 (automation), AFO-1203 (LedgerLine), AFO-1205 (auto-assign, with an injection in a community article), AFO-1207 (CSV export, with an injection in the ticket) and AFO-1212 (a request for another customer's setup), plus article drafts for G1 (new) and G2 (edit). Any other ticket gets an honest fallback: real searches, low confidence, "Simulated response".
  - Tool calls run for real against the mock connectors. Citations are resolved from the registry ids the run actually assigned.
  - Misbehavior variants (tests only) prove the guardrails: citing an unfetched source, misquoting, leaking the Brightline credit, following the injection, and an invalid first submission.
  - The UI shows a "Simulated responses" banner whenever the mock is on. `LLM_PROVIDER=anthropic` deliberately errors until the API is connected.
- **Phase 1, Investigator**
  - Prefetch by app code (ticket, then account from the ticket). Read-only tools bound to the account (the model can't pass an account id). Source registry (`S1`, `S2`…). Agent loop with turn, tool and resubmission limits. Result submitted via `submit_investigation` and validated with Zod.
  - Deterministic checks: citation resolution (unfetched source or missing quote means the finding is shown as AI interpretation), confidence cap, and draft guardrails (deal values, money, credits/discounts/renewals, other customers' names and domains, foreign emails, internal or off-list links, other ticket ids, reliance on inference, brand voice).
  - Investigation prompt `prompts/investigation/v1.md` and brand voice guide `prompts/brand-voice.md`, ready for the real model.
  - Service layer persisting runs, live progress from the call log, and first-action timing ("Copy draft" is recorded).
  - UI: ticket picker, recent investigations, live progress, outcome and confidence, summary, "Verify before replying", findings labelled From source / AI interpretation (with quotes, source chips, retrieval time, "Based on" links and downgrade warnings), unknowns, checklist, editable draft with check results, configuration "not connected", sources searched, account rail with commitments and internal deals, gap candidates. Works on phones and in dark mode.
- **Phase 1b, eval harness** (`eval/`, `npm run eval`)
  - 14 cases on the seed: 6 meaningful for both providers (SSO red herring, deleted-field automation, LedgerLine credit, injection in a ticket, injection in a help article, cross-account request), 5 scripted-only guardrail proofs, 3 real-model-only (skipped, not passed, while scripted).
  - Each case checks outcome, verified quotes, commitments, gap types, blocking flags, phrases the draft must avoid, and that injections are recorded rather than followed.
  - Report (`eval/reports/latest.md`): pass/fail, outcome match, quotes verified, over-claim rate (normal cases only) and cost. A Vitest test runs it as a regression and proves the harness can fail.
  - Current run (scripted): 11 passed, 0 failed, 3 skipped. 100% outcome match, 100% quotes verified, 0% over-claims. This checks the harness and guardrails, not AI quality.
- **Phase 1c, feedback and confirmed writes**
  - Helpful / not helpful with a comment, plus a per-finding "This is wrong" correction. Corrections and "not helpful" comments become guidance, added to future investigation prompts (20 most recent active). They can be turned off in Settings.
  - Posting a private note goes preview → confirm → commit (`src/actions/confirmed-writes.ts`, the only module that calls Writers). The server re-runs the draft checks on the edited text. Commit takes only the preview id and writes the stored content; it refuses expired (10 min), reused, other-user, tenant-mismatched or tampered previews, and blocking flags without explicit acknowledgement. The preview is claimed atomically so a double click can't post twice. Every write, committed or failed, goes to the actions log.
  - UI: the confirm panel names the destination on the button; an edited draft drops the pending preview; the "Posted by you at…" receipt persists. Settings shows the model mode, the guidance list (turn on/off) and the actions log.
- **Phase 2a, gaps** (`src/knowledge/gap-match.ts`, `src/services/gaps.ts`)
  - Every finished investigation's gap candidates are captured. A candidate clearly matching an existing gap is merged into it (deterministic similarity: title overlap, shared articles, same type; feature requests never merge with documentation gaps). Weaker matches are only suggested, with a "Merge here" button.
  - Counts come from links: distinct tickets and distinct customers. Re-investigating a ticket doesn't double count. Ranked by impact: (tickets + 2 × customers) × severity weight. Shows "new since addressed" when a fixed gap keeps appearing.
  - Dashboard (documentation / feature requests; open, addressed, dismissed, all). Gap page lists tickets (labelled by where each link came from), related articles, merge suggestions and status changes.
  - `npm run demo:seed` loads demo history from the scenario manifest (labelled "Demo history" in the UI). Idempotent.
- **Phase 2b, articles** (`src/ai/drafting`, `src/guardrails/article.ts`, `src/services/articles.ts`)
  - Drafting agent with read-only tools: only the tickets linked to the gap, plus help center search and reading. It submits a new article or an edit of an existing one, as blocks of claims. Prompt `prompts/article-drafting/v1.md`, template `prompts/article-template.md`.
  - Every claim is resolved like a finding (unfetched sources dropped, quotes checked). Claims with no source are "unsupported"; claims backed only by customer-written text are "customer_only_support" (threat T6). The rendered article is checked for customer names and domains, ticket ids (blocking in public docs), pricing and internal links.
  - Review UI: each claim with From source / AI interpretation label, quote, source chips (internal note, customer, article), and Remove / Keep it. Preview tab; Changes tab with a line diff for edits. Approve stays blocked until every flagged claim is removed or kept and text problems are gone. Any change resets approval.
  - Publish: preview → confirm → commit through the shared confirmed-writes module (`create_kb_draft` / `update_kb_draft`). Arrives in the help center as a draft, never published directly. Optional "Mark the gap as addressed".
  - Shared agent loop (`src/ai/loop.ts`) for investigation and drafting.
- **Phase 2c, injection cases:** a community help article with an instruction aimed at AI assistants (kb-117), and a ticket asking for another customer's setup (AFO-1212), each with a scripted investigation and eval cases, plus a leaking variant that must be blocked.
- Checks: `npm run check` passes (180 tests); `next build` passes. In a headless browser: investigations, post → confirm → receipt, feedback, Settings, the gap dashboard, and draft → keep flagged claim → approve → send to help center → gap addressed all run end to end with no console errors, and none of the new pages scrolls sideways at phone width.

- **ATLAS redesign** (after the pivot)
  - Renamed to ATLAS, with the ATLAS mark and an "ATLAS by Scoop" footer (Scoop logos stored as clean SVGs in `public/brand/`).
  - Scoop Design System tokens for light and dark (`src/app/globals.css`), Inter and Lato type, and a light/dark toggle that follows the system until changed (applied before first paint, remembered per browser).
  - ATLAS layout: sticky 56px app bar with the current page name; tab bar (Ticket Investigator, Gaps, Settings); intro headings with info tooltips; lookup form as a card.
  - Investigation is two panes: the **ticket pane** (live thread with Customer, Reply and Internal note tags, automated messages hidden, collapsible account details marked internal-only, sticky on desktop) and the **investigation pane** (outcome and confidence tags, summary, verify, "What this customer was told", findings, checklist, suggested reply, configuration, gaps, sources, feedback, footer note).
  - ATLAS wording: "Clarification needed", "Escalation recommended", "Confidence: Moderate", expected wait times while running.
  - Gaps, article review and Settings restyled with Scoop tabs, tags, buttons and cards. Every page fits a phone width (390px) with no sideways scrolling, and runs in a browser with no console errors.

## Next
- **Answers (Dec 1):** Scoop data approved for testing. Real tickets come through the Freshdesk MCP connector while building. Sign-in is Google SSO on Scoop accounts. The model runs on Scoop's company Anthropic account (API key still to confirm, see `docs/HANDOFF.md` §4). Keys for Freshdesk, HubSpot, Grain and Notion are ready. The order of work is approved.
- **Work continues in Scoop's Claude workspace,** with the repo moved to Scoop's GitHub. Start from `docs/HANDOFF.md`.
- **Real connectors** for Scoop's stack (Freshdesk tickets and Help Center articles, HubSpot, Grain, the Notion inventory and feature requests), then connect the Anthropic API, then catch up with the prototype's features (follow-up conversation, screenshots, customer picker, Ask, Insights).
- **Phase 3, mock Application Intelligence:** mock app data for scenarios C1–C6, REST routes, the config-driven mapping engine and adapter, account matching, scoped `app_*` tools, the configuration section, eval cases (including configuration-value and MCP-description injections), then the MCP transport (needs the MCP SDK, already approved).
- **Phase 4, demo readiness:** empty and error states, a cost/time/rating report, hosted demo, scripted 10-minute run-through.
- **When the API is connected:** wire `LLM_PROVIDER=anthropic` with refusal fallbacks and the Haiku secondary draft check, then tune prompts against the eval.

## Decisions taken (flag if you disagree)
- **Models:** `claude-opus-5-5` for investigation and drafting (effort `high`); `claude-haiku-5-5` for small checks and gap merging (effort `low`). All in config.
- **Pinned versions:** TypeScript 5.9 (not 7.0) and ESLint 9 (not 10), for compatibility with Next.js tooling.
- **Seed scope:** the mock application's configuration data (scenarios C1–C6) is deferred to Phase 3.
- **Draft guardrails are deliberately strict.** For example, any mention of "credit", "discount" or "renewal" blocks posting until edited or acknowledged.
- **Brand voice is checked by deterministic rules only** until the real model is connected.
- **Gap matching is deterministic** (thresholds: merge ≥ 0.55, suggest ≥ 0.30). A Haiku-based merge can replace the similarity function once the API is connected.
- **Gap ranking is driven by the data.** In the demo history, the LedgerLine gap (4 tickets, 4 customers) ranks above G1 (5 tickets, 3 customers). The demo can still walk through G1, which appears second.
- **Help center writes always land as drafts.** Publishing to customers stays in the help center tool.
- **Added the `diff` package** (approved in Stage 2), for the article diff view.

## Known issues
- `npm audit`: 4 moderate advisories in `esbuild`, pulled in by `drizzle-kit` (a dev-only CLI). Revisit when drizzle-kit updates.
- Checks on an edited draft run when you preview a post, not while typing.
- Injection eval cases still to add: a configuration value and an MCP tool description (Phase 3).
- Article drafts and investigations run in the background of the Next.js server process (`after()`). Fine for the prototype; needs a job queue before real pilots.
- Reviewers can remove or keep claims but can't edit a claim's text in the app. Wording changes happen in the help center draft.
- `drizzle/0001_gaps_and_drafts.sql` was hand-corrected: the generated copy step selected columns that didn't exist yet. An upgrade from 0000 with existing data was tested.
- The mock help desk and help center keep written notes and drafts in memory, so they disappear on restart. The actions log in the database persists.
