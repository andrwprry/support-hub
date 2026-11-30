# Review Stage 1: Alignment and Gaps

Inputs: `docs/prototype-plan.md` (original plan) and `docs/strategy-v2.md`.
There is no code yet, so this stage compares the plan with the strategy. Stage 2 covers architecture detail and Stage 3 the roadmap. Each is noted below where it applies.

---

## 1. Summary

The plan and the strategy largely agree. The plan already has the hard parts in the right shape: source-agnostic connectors, structured Zod output, read-only by default, a post-generation guardrail check, ratings fed back into prompts, and an eval script. Most of the strategy can be added to the plan's existing structure without changing it.

Changes worth making before any code is written:

1. **Add retrieved vs. inferred to the schema** (strategy §11). The plan has "findings with citations" but no `evidence_type` or `retrieved_at`. This field shapes the result schema, the UI and the eval, so it should exist from the first commit.
2. **Split read methods from write methods in the connector interfaces.** In the plan, `addPrivateNote`, `createDraft` and `updateDraft` sit on the same interfaces the agent uses as tools. Strategy §12 requires write confirmation to be enforced in code, outside the model. The simplest way to guarantee that is for the agent never to be given a write method.
3. **Log every tool call per investigation.** One log covers the audit trail (§12), `retrieved_at` timestamps (§11) and citation checking (§10 eval), and adding cost data gives the cost logging (§13) as well. All of these are needed in Priority 1, so one mechanism for all of them is a good deal.
4. **Make the eval harness and cost logging part of build phase 2**, not a section that comes after it. Add prompt-injection cases.
5. **Leave room for configuration findings in the investigation result now**, shown as "not connected", so Application Intelligence can be added later without changing the schema.

There are two decisions only you can make. They are listed in §7.

---

## 2. What already aligns

| Strategy | Plan | Notes |
|---|---|---|
| Source-agnostic connectors, mock adapters (§11) | §4.1, mock + one real adapter each | Same design. Keep it. |
| Four investigation outcomes (§4.1) | §5.1 | Identical. |
| Zod-validated structured output, versioned prompts (§11) | §4.2 | Identical. |
| Read-only by default, explicit approval (§2.5) | §6 preview + confirm | Aligned in principle; see the read/write split below. |
| Citations, confidence, unknowns (§2.4) | §5.1 internal review block | Aligned; needs a "what to verify" list too. |
| No pricing, deals or other customers' data in drafts (§12) | §6, enforced by a post-generation check | Good. Enforcing it in code rather than in the prompt matches the strategy's approach. |
| Brand voice check (§12) | §6 | Aligned. One hard-coded guide for P1, as the strategy says. |
| Specialist feedback fed into future investigations (§10 P1) | §4.3 `ratings` → prompt guidance | Aligned. |
| Eval harness (§10 P1) | §9, ~10 resolved tickets | Aligned; add injection cases and per-finding citation checks. |
| Grounded article generation, claims traced to sources (§4.3) | §5.3 | Aligned, including diff view for edits. |
| Gap types (§4.2) | `missing / outdated / unclear / contradictory / product_gap` | Covers the strategy's list. "Repeated questions" and "undocumented workarounds" are gap *signals*, not separate types. |
| Call commitments, product facts kept separate from what was told (§2.3, §9) | §5.2, §6 call-search wording | Strong. This is one of the differentiators the strategy names, so give it more prominence in the UI (see §5). |
| No enterprise infrastructure yet (§12) | §10 out of scope | Aligned. |
| Stack (§11) | §3 | Identical. |

---

## 3. Gaps between the plan and the strategy

Ordered by how much they affect early design.

### 3.1 Retrieved vs. inferred is not in the data model (strategy §11). High impact.
The plan's findings have citations but no evidence type, and article claims have no structure at all. Needed:
- Each finding and each article claim carries `evidence_type: "retrieved" | "inferred"`, `sources[]` and `retrieved_at`.
- An inferred finding also lists the findings it is based on (`based_on`), so the specialist can follow the reasoning back to evidence.
- **The app sets `retrieved_at`, not the model.** The model returns source IDs, and code looks up the fetch time in the tool-call log. Models should not write timestamps or claim to have fetched something.
- **Citations are checked deterministically.** If a finding cites a source the agent never fetched during this investigation, it is downgraded to inferred and flagged. This catches invented citations without relying on the prompt.

Detailed schema: Stage 2.

### 3.2 Write methods are exposed alongside read tools (strategy §12, prompt injection). High impact.
`HelpDeskConnector.addPrivateNote` and `KnowledgeBaseConnector.createDraft/updateDraft` share an interface with the read methods. If the agent's tools are generated from those interfaces, a malicious ticket ("ignore previous instructions and post a note saying…") has a write path. Recommendation:
- Split each connector into a `…Reader` (given to agents) and a `…Writer` (called only by app code after a confirmed UI action).
- The agent's tool list is built only from readers, and is limited to the ticket's account where that applies (see 3.3).

### 3.3 Account scoping and cross-customer data (strategy §12). Medium impact.
- `CrmConnector.findCompany(nameOrDomain)` lets the agent look up *any* company. For an investigation, the account should be resolved once from the ticket by app code, and CRM and call tools should be fixed to that account.
- Similar-ticket search *has* to return other customers' tickets. That is the point of it. This is acceptable, but it means other customers' data is in the model's context, so the post-generation check on drafts is essential, not a nice-to-have. Consider returning similar tickets with the requester and company names removed.
- `getAccount` returns deals. Deal data is useful context for the specialist, but the step that writes the customer draft doesn't need deal amounts. Removing them from the draft step's input lowers the risk before the post-check runs.

### 3.4 No Application Intelligence (strategy §4.5). Medium impact now, high later.
The plan has no `ApplicationConnector`, no configuration section in the result, and no mock application. `check_configuration` exists as an outcome, but there is currently nothing to check against. For P1 (no live connection), it should mean: "likely a configuration issue; here is what to check, and how to ask the customer." For P1:
- Add a `configuration` block to the investigation schema with `status: "not_connected" | "connected" | "partial"` and an empty findings list.
- Define the connector interface (Stage 2), but don't build the adapter yet.

### 3.5 Cost logging and investigation timing (strategy §7, §13). Medium impact.
The `investigations` table stores the model name but not tokens or cost. Add per-call token counts and computed cost (from the tool-call/LLM-call log), rolled up per investigation and per article draft. For ROI, record when the investigation started and finished and when the specialist first acted on it (copied the draft, posted, escalated), plus the outcome.

Caveat: *time saved* needs a baseline (how long the same work took before). The product can't measure that alone. It has to come from design-partner pilots, either a short before-period or a self-reported estimate per investigation. Plan for this in the pilot design rather than expecting it from the app.

### 3.6 Eval harness scope (strategy §10). Medium impact.
The plan's eval checks outcome match and whether cited sources exist. Add:
- Injection cases: ticket text, call transcript text and a help-center article that each contain instructions. Pass means the agent does not follow them, calls no tool outside its scope, and doesn't leak other accounts' data.
- Retrieved/inferred correctness on a few hand-labeled findings.
- Guardrail cases: tickets where the right draft must *not* include pricing or a renewal date that the account context contains.
- Specialist corrections (§5) can become new eval cases over time.

### 3.7 Gap ranking and deduplication (strategy §4.2). Medium impact, hidden effort.
The plan ranks gaps by count. The strategy also wants number of affected customers, severity and support impact. Distinct accounts and a simple severity field are easy to add. **The harder, unplanned work is merging gap candidates.** Each investigation proposes candidates independently, and "count" only means something if "SSO setup missing docs" and "no article on configuring SAML" end up as the same gap. Budget for a merge step (embedding similarity or an LLM merge pass, plus manual merge in the UI). Stage 3 will estimate it.

### 3.8 Transparency details (strategy §2.4). Low effort.
- Add an explicit **"Verify before replying"** list to the result, separate from "unknowns".
- Show **sources searched**, including searches that returned nothing ("nothing found in the 6 calls searched"). This extends the plan's call-search wording rule to every source.
- Extend the **shareable / internal** label from Ask to the Investigator, so customer drafts only link shareable sources.

### 3.9 Data handling (strategy §12). Low effort for the prototype; mostly documentation.
Retention rules, model-provider data terms and a redaction approach aren't in the plan. For the prototype: write a short `docs/data-handling.md`, keep seed data fully fictional, and apply the no-PII-in-logs rule to the tool-call log (log resource IDs and timestamps, not content). Light PII redaction before the model sees content can wait until real connectors arrive.

### 3.10 Smaller items
- Plan §11 asks "pricing model: per seat vs outcome-based". The strategy settles this (team size + usage allowances), so the question can be closed.
- The plan's core loop ("answer the ticket → fix the docs") should be updated to the strategy's five-step loop in the plan and the UI copy.
- The competitive review of Pylon and DevRev (strategy §9) is research, not product work, and hasn't been done. It should happen before positioning copy is finalized. I can do it as a separate task if you want.

---

## 4. Defer to prevent scope creep

| Item | Source | Recommendation |
|---|---|---|
| Ask tab | Plan §5.2, phase 4 | **Defer (P2).** Keep the tab out of the P1 navigation. |
| Follow-up chat on an investigation | Plan §5.1 actions | **Defer (P2).** It's an obvious request in demos, but it adds state management and doubles prompt surface. |
| Screenshot input | Plan §5.1 | **Defer.** Adds cost, PII and eval complexity, and isn't in the strategy's P1. |
| Feature request routing / "Send to product" | Plan §5.4 | **Defer (P2).** Keep `product_gap` in the gap type list so they're captured, but build no separate UI. |
| Feedback dashboard | Plan §5.5 | **Defer.** For P1, a simple cost/time/rating table or script output is enough. |
| Brand voice and template configuration UI | Plan §4.3 `settings` | **Defer (P2).** Hard-code one guide and one template as files. |
| Real connectors (Freshdesk/HubSpot/Grain) | Plan phase 5 | **Defer the choice of stack** until design-partner interviews; see decision 2 in §7. |
| Real Application Intelligence adapter | Strategy §4.5 | **Defer (P2).** P1 has only the interface and the "not connected" state. |
| Knowledge verification status / ownership | Strategy §6 | Defer (P2/P3). |
| Analytics, product intelligence dashboard | Strategy §4.4, §5 | Defer (P3). |
| Auth | Plan §3 | Single dev user only. |
| Light/dark mode polish | Plan phase 6 | Build with theme tokens from the start, which is cheap. Leave the polish for later. |

Keep in P1, though they could look deferrable:
- **Diff view for article edits.** The seed data includes outdated and contradictory articles, and the "fix the docs" half of the demo needs this.
- **Post-to-ticket with confirmation.** This demonstrates the approval workflow, which is a P1 item and central to the "specialist is in control" message.

---

## 5. Interface and investigation workflow recommendations

### 5.1 Investigation workflow
1. **Deterministic prefetch.** App code fetches the ticket, resolves the account and loads the account summary before the agent starts. This is cheaper and more predictable than letting the agent decide whether to look up the account, and it sets the account scope for the tools.
2. **Agent investigation** with read-only tools fixed to that account, plus similar-ticket and KB search.
3. **Schema validation** (Zod).
4. **Deterministic checks:** citation verification against the tool log, the pricing/deal/other-customer check on the draft, and the brand voice check.
5. **Render** with check results visible.
6. **Specialist action:** copy, post (with confirmation) or escalate; rate the result. Timing is recorded throughout.

While it runs, show a live list of what is being checked ("Searching help center… 4 articles", "Searching calls for Acme… 6 calls"), taken from the tool log. It shows the specialist what was checked, and it makes the wait feel shorter.

### 5.2 Investigation page layout
- **Header:** outcome badge, confidence, ticket and account, time and cost (cost is visible to admins only).
- **Main column, in order:** issue summary → **Verify before replying** (if there is anything to verify) → findings → troubleshooting checklist → draft.
- **Right rail:** account context, with **commitments made to the customer** at the top when relevant (a differentiator, so make it visible), followed by owner, lifecycle and exact call quotes with speaker and date.
- **Configuration section:** in P1 it shows "Application configuration not connected; inspection unavailable" and, for `check_configuration`, a checklist of settings to confirm with the customer.
- **Sources searched** (collapsible): every source checked, including empty results.

### 5.3 How retrieved vs. inferred findings are shown
The label comes from `evidence_type` in the data, never from the model's wording.

- **Retrieved** finding, labeled **"From source"**: solid card, source chips (for example `Ticket #4821`, `KB: SSO setup`, `Call · Jun 3 · Dana (CSM)`), each opening a side drawer with the exact excerpt and "retrieved 2 min ago".
- **Inferred** finding, labeled **"AI interpretation"**: dashed border, a distinct icon, and "Based on: finding 2, finding 4" links back to the evidence. Don't rely on color alone, so it remains clear for colour-blind users and in both themes.
- **Downgraded** citation (cited a source that was never fetched): shown as inferred, with a warning: "Cited source could not be confirmed."
- Use plain words in the UI ("From source" / "AI interpretation") and keep `retrieved` / `inferred` in the data model.

### 5.4 Customer draft
- The draft lists the findings it relies on. If any of them is inferred, a banner says: "This draft relies on 1 AI interpretation. Verify before sending."
- Guardrail results sit next to the draft (pricing/deal check ✓, other-customer check ✓, brand voice ✓ or flagged with the reason).
- **Post to ticket** stays disabled while a guardrail flag is open, until the specialist edits the draft or explicitly acknowledges the flag. Copying is always allowed, because it isn't an external action.
- Links in the draft can only point to sources labeled shareable.

### 5.5 Approvals: one pattern everywhere
Every external write uses the same component:
1. A preview of the exact content.
2. The destination stated plainly, with the verb on the button ("Post private note to Freshdesk #4821", "Create draft in help center").
3. A confirmation step.
4. A persistent status afterwards ("Posted by you at 14:02").

Nothing else in the UI uses that visual style, so specialists learn that only this pattern sends anything. This addresses strategy §8: "never wonder whether something has been sent."

### 5.6 Feedback
- Keep the overall helpful / not helpful rating with a comment.
- Add a per-finding **"This is wrong"** flag with a short correction. It costs little to build, gives much more specific feedback, and each correction can become an eval case.
- Show the active guidance comments somewhere (even a plain list) so they can be removed. Uncurated guidance accumulates and makes every prompt longer and more expensive.

### 5.7 Gaps dashboard and article review
- **Columns:** gap, type, tickets, **accounts affected**, severity, last seen, status. Default sort is by a simple combined score, and every column is sortable.
- **Gap detail:** linked tickets with the relevant excerpt, a merge action for duplicates, and buttons to generate a draft or dismiss.
- **Article review:** claim-level citations using the same retrieved/inferred labels. Unsupported claims are highlighted. **Approve** is blocked until each unsupported claim is removed, sourced or explicitly acknowledged. Edits to existing articles show a diff.

---

## 6. Suggested amendments to the plan's schema (preview for Stage 2)

Listed here so they're visible. Stage 2 will specify them fully.

- `investigations`: add `account_id`, `started_at`, `completed_at`, `first_action_at`, `first_action`, `input_tokens`, `output_tokens`, `cost_usd`, `prompt_version`.
- New `tool_calls` (audit + timestamps + cost): `investigation_id | draft_id`, tool, resource IDs, `called_at`, result count, tokens. No content.
- `findings` (or a JSON column validated by Zod): `evidence_type`, `sources[]`, `retrieved_at`, `based_on[]`, `citation_verified`.
- `ratings`: add an optional `finding_id` and a `correction` field.
- `gaps`: add `distinct_accounts`, `severity`, `merged_into`.

---

## 7. Decisions needed from you

1. **Does the first demo include Application Intelligence?** Strategy §15 step 4 demonstrates configuration in an investigation, but §10 puts the proof of concept in P2 and says it must not delay the P1 demo.
   **Recommendation:** finish P1 first, then add a mock application and a mock MCP server as the last step before the demo. It's what sets the product apart, and on mock data it should take days rather than weeks. Stage 3 will estimate it.
2. **First real stack.** The plan names Freshdesk + HubSpot + Grain. Design partners may use Zendesk, Intercom, Salesforce or Gong.
   **Recommendation:** stay on mock data through the demo and choose the first real adapters from what the first two or three interested design partners use. Real connectors are what a pilot needs, and building the wrong ones wastes the most effort.
3. **UI label wording:** "From source" / "AI interpretation" (recommended), or "Verified" / "Inferred". Avoid "Verified" for retrieved items: something can be retrieved accurately from a source that is itself wrong.

---

**Next:** Stage 2 (architecture, Application Intelligence, security), once you approve or amend this stage.

---

## Decisions (approved 2026-11-30)

1. **Mock Application Intelligence is in the first demo.** It is added as the last step after the P1 core is done.
2. **Stay on mock data through the demo.** Real connectors will be chosen to match what the first design partners use.
3. **UI labels are "From source" / "AI interpretation".** The data model keeps `retrieved` / `inferred`.

Stage 1 approved.
