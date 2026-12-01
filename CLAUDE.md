# ATLAS: working agreements for Claude

ATLAS is Scoop's support investigation tool (Next.js + TypeScript + Drizzle/SQLite, Anthropic API). Start every session by reading `PROGRESS.md` (status, decisions, known issues) and, for a new session, `docs/HANDOFF.md`.

## Commands

- `npm run check`: typecheck + lint (including layer boundaries) + all tests. Run it before every commit.
- `npm run eval`: replays eval cases. The report is written to `eval/reports/latest.md`.
- `npm run dev` / `npm run build`; `npm run db:migrate`; `npm run demo:seed` (demo gap history); `npm run db:generate` after schema changes (review the SQL: drizzle-kit's table-rebuild copy step once selected columns that didn't exist yet).

## Rules

- **Read-only by default.** Agents only get Reader tools, bound to a scope built by app code. Writers are called only from `src/actions/confirmed-writes.ts`, after a server-side preview and a confirm. Never add a write tool to an agent.
- **Layer boundaries are enforced by ESLint** (`eslint.config.mjs`) and tested in `src/config/boundaries.test.ts`. Don't weaken them to make an import work.
- **Retrieved vs. inferred lives in the data model,** not in prompts. Citations and quotes are checked in `src/guardrails/citations.ts`; draft and article checks are in `src/guardrails/`.
- **Prompts are versioned files** in `/prompts`. Model, effort and limits per step are in `src/config/models.ts`.
- **New connectors implement the Reader/Writer interfaces** in `src/connectors/*/types.ts` and must pass the shared contract tests (`src/connectors/*/contract.ts`). Choose adapters only in `src/config/wiring.ts`.
- **Real Scoop data never goes into the repo:** no ticket text, customer names or exports in code, fixtures, tests or commits. Real eval cases go in `eval/private/` (gitignored). The Acme seed (`src/seed/acme`) is fictional and stays for tests and demos.
- **Secrets** come from environment variables or the environment's secret store only. `.env.example` lists names, never values. Never ask for a key in chat.
- **Logs are metadata only** (`llm_calls`, `tool_calls`, `action_log`). Never log ticket or call content.
- **Ask before** adding a major dependency or changing the stack.
- **Keep `PROGRESS.md` updated:** what's done, what's next, decisions, known issues.
- **UI** uses the Scoop Design System tokens in `src/app/globals.css` through semantic Tailwind names (`bg-surface`, `text-muted`, `bg-accent`, `text-retrieved`…). Use `Pane`, `Tag` and `btn()` from `src/ui/`. Check every page at phone width (390px, no sideways scrolling) and in dark mode.
