/** Acceptance check for Phase 0: call every mock Reader and print what came back. */
import { createMockConnectors } from "../src/connectors/mock";
import { FIXTURE_TENANT, fixtures } from "../src/seed/fixtures";

const c = createMockConnectors(fixtures);
const scope = { tenantId: FIXTURE_TENANT, ticketId: "T-1", accountId: "co_alpha" };
const results = {
  getTicket: await c.helpDesk.getTicket(scope),
  searchSimilarResolved: await c.helpDesk.searchSimilarResolved(scope, "calendar sync"),
  searchArticles: await c.knowledgeBase.searchArticles(scope, "calendar"),
  getAccount: await c.crm.getAccount(scope),
  listCalls: await c.calls.listCalls(scope),
  searchTranscripts: await c.calls.searchTranscripts(scope, "calendar sync"),
};
for (const [name, r] of Object.entries(results)) console.log(`${name}: ${r.sources.length} sources, ${r.text.length} chars of model-visible text`);
