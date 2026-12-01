# ATLAS by Scoop

Ticket investigation and support intelligence for the Scoop support team, built to replace the ATLAS prototype and to grow into a product. *Better tools. Better support. More human.*

UI follows the Scoop Design System tokens (light and dark) in `src/app/globals.css`.

Product direction and review: `docs/` (start with `docs/strategy-v2.md`, then `docs/review-*.md`). Status: `PROGRESS.md`.

## Run locally

```bash
npm install
cp .env.example .env.local
npm run db:migrate      # creates data/app.db
npm run demo:seed       # optional: loads demo gap history
npm run dev             # http://localhost:3000
```

## Checks

```bash
npm run check           # typecheck + lint (including layer boundaries) + tests
npm run eval            # replay eval cases, report in eval/reports/latest.md
npx tsx scripts/smoke-connectors.ts
```

## Layout

| Path | What |
|---|---|
| `src/domain` | Zod schemas: sources, findings (retrieved/inferred), investigation result, articles, application config |
| `src/connectors` | Reader/Writer interfaces per system, mock adapters, shared contract tests |
| `src/scope` | Scopes built by app code; agent tools close over them |
| `src/log` | Call log (LLM + tool calls, metadata only) and cost calculation |
| `src/ai` | LLM wrapper, shared agent loop, investigation and drafting agents, scripted model |
| `src/guardrails` | Citation resolution, draft and article checks |
| `src/knowledge` | Gap matching and ranking |
| `src/actions` | Confirmed writes: the only code that calls Writers |
| `src/services` | What the UI calls |
| `eval` | Eval cases, harness and runner |
| `src/db` | Drizzle schema (SQLite locally), migrations in `drizzle/` |
| `src/config` | App name, model routing, prices, composition root (`wiring.ts`) |
| `src/seed` | Mock datasets (test fixtures now; Acme Field Ops demo seed in Phase 0b) |
| `src/app`, `src/ui` | Next.js UI |

Layer rules are enforced by ESLint (`eslint.config.mjs`) and tested in `src/config/boundaries.test.ts`.
