# PROGRESS

## Status
Phase 1 core (the Investigator) **done**, running on the scripted model (no Anthropic API connected, by your choice). Next: Phase 1b (eval harness) and 1c (feedback and confirmed writes).

## Done
- Strategy review, Stages 1–3: `docs/review-*.md`, all approved. Seed story approved (`docs/seed-story.md`).
- **Phase 0, foundations:** app shell, domain schemas, Reader/Writer connectors, mock adapters with contract tests, Drizzle schema, call log, LLM wrapper with cost, ESLint layer boundaries.
- **Phase 0b, Acme Field Ops seed** (`src/seed/acme`): 5 accounts, 19 articles, 35 tickets, 10 call transcripts. Every planted gap, commitment, feature request and injection is traced to records by tests.
- **Scripted model** (`src/ai/scripted`, `LLM_PROVIDER=mock`, the default)
  - Plays back hand-written investigations for AFO-1201 (SSO), AFO-1202 (automation), AFO-1203 (LedgerLine) and AFO-1207 (CSV export with an injection attempt). Any other ticket gets an honest fallback: real searches, low confidence, "Simulated response".
  - Tool calls run for real against the mock connectors. Citations are resolved from the registry ids the run actually assigned.
  - Misbehavior variants (tests only) prove the guardrails: citing an unfetched source, misquoting, leaking the Brightline credit, following the injection, and an invalid first submission.
  - The UI shows a "Simulated responses" banner whenever the mock is on. `LLM_PROVIDER=anthropic` deliberately errors until the API is connected.
- **Phase 1, Investigator**
  - Prefetch by app code (ticket, then account from the ticket). Read-only tools bound to the account (the model can't pass an account id). Source registry (`S1`, `S2`…). Agent loop with turn, tool and resubmission limits. Result submitted via `submit_investigation` and validated with Zod.
  - Deterministic checks: citation resolution (unfetched source or missing quote means the finding is shown as AI interpretation), confidence cap, and draft guardrails (deal values, money, credits/discounts/renewals, other customers' names and domains, foreign emails, internal or off-list links, other ticket ids, reliance on inference, brand voice).
  - Investigation prompt `prompts/investigation/v1.md` and brand voice guide `prompts/brand-voice.md`, ready for the real model.
  - Service layer persisting runs, live progress from the call log, and first-action timing ("Copy draft" is recorded).
  - UI: ticket picker, recent investigations, live progress, outcome and confidence, summary, "Verify before replying", findings labelled From source / AI interpretation (with quotes, source chips, retrieval time, "Based on" links and downgrade warnings), unknowns, checklist, editable draft with check results, configuration "not connected", sources searched, account rail with commitments and internal deals, gap candidates. Works on phones and in dark mode.
- Checks: `npm run check` passes (138 tests); `next build` passes; both demo investigations run end to end in a headless browser with no console errors.

## Next
- **Phase 1b, eval harness:** replay the seed scenarios (normal, injection, guardrail cases) and report outcome match, citation status, over-claim rate and cost. Runs against the scripted model now; it becomes meaningful once the real model is connected.
- **Phase 1c, feedback and confirmed writes:** ratings, per-finding "This is wrong" corrections, active guidance list, and preview → confirm → commit for "Post private note".
- **When the API is connected:** wire `LLM_PROVIDER=anthropic` with refusal fallbacks and the Haiku secondary draft check, then tune prompts against the eval.

## Decisions taken (flag if you disagree)
- **Models:** `claude-opus-5-5` for investigation and drafting (effort `high`); `claude-haiku-5-5` for small checks and gap merging (effort `low`). All in config.
- **Pinned versions:** TypeScript 5.9 (not 7.0) and ESLint 9 (not 10), for compatibility with Next.js tooling.
- **Seed scope:** the mock application's configuration data (scenarios C1–C6) is deferred to Phase 3.
- **Draft guardrails are deliberately strict.** For example, any mention of "credit", "discount" or "renewal" blocks posting until edited or acknowledged.
- **Brand voice is checked by deterministic rules only** until the real model is connected.

## Known issues
- `npm audit`: 4 moderate advisories in `esbuild`, pulled in by `drizzle-kit` (a dev-only CLI). Revisit when drizzle-kit updates.
- Editing a draft doesn't re-run the checks yet. The UI says so; re-checking comes with confirmed posting in 1c.
- Investigations run in the background of the Next.js server process (`after()`). That's fine for the prototype, but needs a job queue before real pilots.
- The Gaps and Settings tabs are still placeholders.
