# PROGRESS

## Status
Phases 0 and 0b **done**. Next: the scripted model (so we can build without the Anthropic API), then Phase 1 (Investigator).

## Done
- Strategy review, Stages 1–3: `docs/review-*.md`, all approved.
- Seed story: `docs/seed-story.md`, approved. The product is not limited to field service; Acme is only the demo world.
- **Phase 0: foundations**
  - Next.js 16 + TypeScript 5.9 + Tailwind 4 app shell: Investigate / Gaps / Settings tabs (placeholders), light/dark theme tokens, app name in one constant (`src/config/app.ts`).
  - Domain Zod schemas (`src/domain`): SourceRef, ModelFinding and resolved Finding (retrieved/inferred rules), InvestigationResult (cross-reference checks: basedOn only points backwards, no unknown finding ids), article claims, application concepts, connector records. Every list is size-capped.
  - Reader/Writer interfaces for help desk, KB, CRM (plus app-only CrmLookup), calls, and ApplicationReader (interface only, no Writer by design).
  - Mock adapters for all four systems, validated at the boundary; tenant and account scope enforced; similar-ticket results have contact details removed; empty call searches say "nothing found in the N calls searched".
  - Shared contract tests (`src/connectors/*/contract.ts`), which real adapters will reuse.
  - Drizzle schema with `tenant_id` on every table, plus a generated migration (`drizzle/0000_init.sql`).
  - Call log (`llm_calls`, `tool_calls`; metadata only) with memory and SQLite implementations; `loggedToolCall` helper.
  - LLM wrapper that records tokens and cost for every call; model, effort and max_tokens per step in `src/config/models.ts`; prices in `src/config/model-prices.ts` (as of 2026-11-03).
  - Layer boundaries enforced with ESLint and proven by tests (bad imports fail).
  - Composition root `src/config/wiring.ts`.
- Checks: `npm run check` passes (64 tests); `next build` passes; the smoke script reaches every mock Reader; migration runs.

- **Phase 0b: Acme Field Ops seed** (`src/seed/acme`), now the default dataset in `createWiring`
  - 5 accounts with deals and CRM notes, 19 articles (2 internal, 3 changelog entries), 35 tickets (20 resolved), 10 call transcripts.
  - All five planted gaps, three feature requests, five commitments, two injection attempts and six configuration scenarios are listed in `scenarios.ts`, with 30 tests proving every id and quote exists.
  - The mock application's configuration data for scenarios C1–C6 is deferred to Phase 3 (its shape depends on the REST/MCP mapping).

## Next
- **Scripted model** (`LLM_PROVIDER=mock`, the default). It plays back realistic tool calls and results per demo ticket, including deliberate misbehavior to exercise the guardrails. You chose not to connect the Anthropic API yet. The UI will show a "Simulated responses" label while it's on.
- Phase 1: Investigator (prefetch, scoped tools, source registry, agent loop, citation resolution, draft guardrails, results UI).
- When the API is connected: prompt tuning and real evaluation runs.

## Decisions taken in Phase 0 (flag if you disagree)
- **Models:** `claude-opus-5-5` for investigation and drafting (effort `high`); `claude-haiku-5-5` for the small checks and gap merging (effort `low`), per strategy §13. All set in config.
- **Exact versions pinned:** TypeScript stays on 5.9 rather than 7.0, and ESLint on 9 rather than 10, for compatibility with Next.js tooling.
- **Refusal fallbacks** (the API's `fallbacks` option) will be enabled when the real API client is wired up in Phase 1.

## Known issues
- `npm audit`: 4 moderate advisories in `esbuild`, pulled in by `drizzle-kit` (a dev-only CLI, never shipped or run in production). Revisit when drizzle-kit updates.
- The UI tabs are placeholders.
