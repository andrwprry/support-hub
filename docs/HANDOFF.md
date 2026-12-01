# Handoff: continuing ATLAS in the Scoop workspace

Written Dec 1, 2026, when work moved from a personal Claude workspace to Scoop's. Read this, then `PROGRESS.md` and `CLAUDE.md`.

## 1. Where things stand

- **Direction:** ATLAS replaces the earlier ATLAS prototype (a claude.ai artifact) as the Scoop support team's investigation tool, and may later grow into a broader product.
- **Built (on mock data, with a scripted stand-in for the model):**
  - Ticket Investigator: two panes, verified citations, draft guardrails, follow-up feedback, confirmed private notes.
  - Gaps dashboard, plus grounded article drafting with review, diff and approval.
  - Eval harness, cost logging, and the Scoop Design System UI.
- **Not yet:** real connectors, the live model, sign-in, hosting.
- **Product decisions so far:** `docs/strategy-v2.md` (strategy), `docs/review-1-alignment.md`, `docs/review-2-architecture.md`, `docs/review-3-roadmap.md` (approved reviews), `docs/seed-story.md` (fictional demo data).

## 2. Answers from the product owner (Dec 1)

| Question | Answer |
|---|---|
| Use of Scoop data | Approved for testing. |
| Getting real tickets while building | Through the **Freshdesk MCP** connector in Claude. |
| Sign-in | **SSO with Scoop's internal Google accounts.** |
| Model access | Scoop's company account. Still to confirm how (see §4). |
| Other credentials | Ready: Freshdesk, HubSpot, Grain, Notion. |
| Order of work | Approved: real connectors → live model → prototype feature parity → sign-in and hosting → real eval set. |

## 3. Next work, in order

### 3.1 Real connectors (read-only first)

Each adapter implements the interfaces in `src/connectors/*/types.ts`, is selected in `src/config/wiring.ts` via `*_ADAPTER` env vars, and must pass the shared contract tests. Contract fixtures for real systems should point at a few agreed test records, with any identifying data kept outside the repo.

| System | Interface | Notes |
|---|---|---|
| Freshdesk tickets | `HelpDeskReader` (+ `HelpDeskLookup`, later `HelpDeskWriter` for private notes) | Ticket plus conversations (customer, public reply, private note). Similar resolved tickets via Freshdesk search; the prototype used filter queries on custom fields (e.g. sub-category plus resolved/closed status). Ignore bot authors (the prototype ignored a "Support Bot"). Remove contact details from other customers' tickets (the mock does this; keep it). |
| Freshdesk Help Center | `KnowledgeBaseReader` (later `KnowledgeBaseWriter` for drafts) | Solution articles: search, read, visibility (internal folders are `internal`). |
| HubSpot | `CrmReader` + `CrmLookup` | Company, owner, lifecycle, deals, contacts, notes. **Customer resolution is the hard part:** Freshdesk company or requester domain → HubSpot company search, and when several match, let the specialist pick (prototype: "Several HubSpot companies could match. Pick the right one."). Add an "account ambiguous" state and a picker. |
| Grain | `CallReader` | Recent calls and transcript search for the resolved company. Keep the "nothing found in the calls searched" wording. |
| Notion | New: a docs inventory target, plus feature requests | The prototype added gaps to the Help Center inventory as "Not Started" and logged feature requests in a Notion database. Model these as Writers behind the confirm flow. |

Check every endpoint, field and rate limit against each vendor's current API docs; don't rely on memory. Give each connector failure a typed, actionable error ("HubSpot connection expired: reconnect…"), and list sources that failed as "not checked" in the investigation rather than failing the whole run.

**The Freshdesk MCP connector** is for development: pulling real example tickets to build and check the adapter, and to assemble the real eval set. The deployed app calls the Freshdesk REST API with its own read-only key.

### 3.2 Live model

- Implement `LLM_PROVIDER=anthropic` in `createModel()` (`src/config/wiring.ts`). It currently throws on purpose.
- Use the official SDK. Add refusal fallbacks (the server-side `fallbacks` option) and the Haiku secondary draft check. Before writing the code, read the Claude API skill and current docs for exact parameters.
- Models and effort are in `src/config/models.ts`; prices are in `src/config/model-prices.ts` and need re-checking.
- Then run `npm run eval` with the real model. The 3 "real-only" cases start counting, and cost per case appears in the report.

### 3.3 Prototype feature parity

Follow-up conversation and re-run, screenshot input, customer override and picker, the Ask tab (support brief, recent commitments, what's open with this account), an Insights tab, and British spelling for drafts. Details and reasons are in `docs/atlas-comparison.md` if it was carried over (it was kept out of the personal repo; see §5), otherwise in `PROGRESS.md`.

### 3.4 Sign-in and hosting

- **Google SSO restricted to Scoop accounts.** Two reasonable routes; choose with whoever runs Scoop's infrastructure:
  - **Host on Google Cloud behind Identity-Aware Proxy.** Sign-in is handled before requests reach the app, so there's almost no auth code. The app reads the user from IAP's signed header and must verify that header.
  - **Add an auth library with the Google provider** (e.g. Auth.js), restricted to the Scoop Google Workspace domain and checking the hosted-domain claim, not just the email suffix. This is a new major dependency, so ask first.
- Replace `DEV_USER_ID` with the signed-in user. Previews already check the user.
- **Move from SQLite to Postgres** for hosting (Drizzle supports both; the schema needs a Postgres dialect). Secrets go in the host's secret manager.
- **Pilot readiness** (Stage 3 §2): retention job, removing personal details from similar-ticket text, roles (specialist/admin).
- **Background work** currently runs in the Next.js process (`after()`). Move it to a job queue before the team relies on it.

### 3.5 Real eval set

Build about 20–30 cases from resolved Scoop tickets with known correct answers (in `eval/private/`, gitignored), plus Scoop-specific injection cases. Keep the Acme cases as regression tests.

## 4. Things to confirm

- **Model access.** A claude.ai Team plan normally covers the claude.ai app, not API usage. The app needs an **Anthropic API key** from Scoop's Anthropic Console organization, billed per token. Confirm with whoever administers Scoop's Anthropic account. At the earlier estimate of roughly $0.30–$1.00 per investigation on Opus, set a monthly spend limit and watch the cost report.
- **Where credentials live** in the Scoop environment (environment secrets or the cloud host's secret manager), and that the Freshdesk, HubSpot, Grain and Notion keys are **read-only** where the vendor allows it. Write access comes later and only for private notes and drafts.

## 5. Moving the repository to Scoop's GitHub

The personal repo is `andrwprry/support-hub` (private). Two ways to move it with full history:

- **Transfer** (keeps issues and settings, and redirects old links): on GitHub, the repo's Settings → General → Danger Zone → Transfer ownership → choose the Scoop organization. You need permission to create repositories there. Optionally rename it to `atlas` afterwards.
- **Mirror into a new Scoop repo** (the personal repo stays until you delete it):
  ```bash
  git clone --mirror https://github.com/andrwprry/support-hub.git
  cd support-hub.git
  git push --mirror https://github.com/<scoop-org>/atlas.git
  ```

**Afterwards:**
- Attach the Scoop repo to your Scoop Claude session.
- Decide what happens to the personal copy. It contains Scoop branding, so archive or delete it once the move is confirmed.
- `docs/atlas-comparison.md` exists only in the personal workspace, because it was never committed there. Copy it across by hand if you want it in the Scoop repo.
- The ATLAS prototype artifact link isn't stored in the repo because it carries a share key. Open the prototype from your Scoop account when you need it.
