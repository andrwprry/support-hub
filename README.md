# [Name]: Support Intelligence Platform

An investigation workspace for B2B SaaS support teams. *Better tools. Better support. More human.*

Product direction and review: `docs/` (start with `docs/strategy-v2.md`, then `docs/review-*.md`). Status: `PROGRESS.md`.

## Run locally

```bash
npm install
cp .env.example .env.local
npm run db:migrate      # creates data/app.db
npm run dev             # http://localhost:3000
```

## Checks

```bash
npm run check           # typecheck + lint (including layer boundaries) + tests
npx tsx scripts/smoke-connectors.ts
```

## Layout

| Path | What |
|---|---|
| `src/domain` | Zod schemas: sources, findings (retrieved/inferred), investigation result, articles, application config |
| `src/connectors` | Reader/Writer interfaces per system, mock adapters, shared contract tests |
| `src/scope` | Scopes built by app code; agent tools close over them |
| `src/log` | Call log (LLM + tool calls, metadata only) and cost calculation |
| `src/ai` | LLM wrapper (records every call); agents arrive in Phase 1 |
| `src/db` | Drizzle schema (SQLite locally), migrations in `drizzle/` |
| `src/config` | App name, model routing, prices, composition root (`wiring.ts`) |
| `src/seed` | Mock datasets (test fixtures now; Acme Field Ops demo seed in Phase 0b) |
| `src/app`, `src/ui` | Next.js UI |

Layer rules are enforced by ESLint (`eslint.config.mjs`) and tested in `src/config/boundaries.test.ts`.
