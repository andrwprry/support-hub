import { describe, expect, it } from "vitest";
import { createMockConnectors } from "@/connectors/mock";
import { FIXTURE_TENANT, fixtures } from "@/seed/fixtures";
import { SourceRegistry } from "./registry";

const scope = { tenantId: FIXTURE_TENANT, ticketId: "T-1", accountId: "co_alpha" };

describe("SourceRegistry", () => {
  it("labels sources with sequential ids and keeps headers", async () => {
    const reg = new SourceRegistry();
    const c = createMockConnectors(fixtures);
    const text = reg.register(await c.calls.searchTranscripts(scope, "calendar sync"));
    expect(text).toMatch(/^\d+ matches for "calendar sync" in the 1 calls searched/);
    expect(text).toContain("[S1 call_transcript:call_a1#L0]");
    expect(reg.get("S1")?.kind).toBe("call_transcript");
  });

  it("reuses an id when the same source is fetched again, keeping every rendering", async () => {
    const reg = new SourceRegistry();
    const c = createMockConnectors(fixtures);
    reg.register(await c.knowledgeBase.searchArticles({ tenantId: FIXTURE_TENANT }, "calendar"));
    const text = reg.register(await c.knowledgeBase.getArticle({ tenantId: FIXTURE_TENANT }, "kb-1"));
    expect(text).toContain("[S1 kb_article:kb-1]");
    expect(reg.all()).toHaveLength(1);
    expect(reg.texts("S1")).toHaveLength(2);
    expect(reg.texts("S1")[1]).toContain("Authorization lasts 180 days");
  });

  it("returns nothing for unknown ids", () => {
    expect(new SourceRegistry().get("S9")).toBeUndefined();
  });
});
