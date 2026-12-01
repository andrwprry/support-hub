import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createLlm } from "@/ai/llm";
import { createScriptedModel } from "@/ai/scripted/model";
import { scriptLibrary } from "@/ai/scripted/scripts";
import { createWiring, type Wiring } from "@/config/wiring";
import { openDb } from "@/db/client";
import { DbCallLog } from "@/log/db-calllog";
import { approveDraft, commitPublish, getDraft, listDraftsForGap, previewPublish, runStoredDraft, startDraftForGap, updateClaim } from "./articles";
import { seedDemoHistory } from "./demo";
import { getGap, listGaps } from "./gaps";
import { setRuntime } from "./runtime";

let wiring: Wiring;
beforeAll(() => {
  const db = openDb(":memory:");
  const log = new DbCallLog(db);
  wiring = createWiring();
  setRuntime({ db, wiring, log, llm: createLlm(createScriptedModel(scriptLibrary), log), simulated: true });
  seedDemoHistory();
});
afterAll(() => setRuntime(undefined));

const gapId = (re: RegExp) => listGaps({ status: "all" }).find((g) => re.test(g.title))!.id;
const kbDrafts = () => (wiring.writers.knowledgeBase as unknown as { drafts: Map<string, { title: string; body: string }> }).drafts;

describe("article drafts", () => {
  it("G1: draft → keep the flagged claim → approve → publish as a help center draft → gap addressed", async () => {
    const g = gapId(/custom field is deleted/);
    const id = startDraftForGap(g);
    expect(getDraft(id)?.status).toBe("drafting");
    await runStoredDraft(id);
    let v = getDraft(id)!;
    expect(v.status).toBe("draft");
    expect(v.progress.map((p) => p.tool)).toEqual(["prefetch:get_article", "prefetch:get_article", "read_linked_ticket", "read_linked_ticket"]);
    expect(() => approveDraft(id)).toThrow(/flagged claim/);

    await updateClaim(id, "C7", { acknowledged: true });
    approveDraft(id);
    const p = previewPublish(id, "u1");
    expect(p.destination).toBe('New draft article "Why an Automation stops running after a custom field is deleted" in the mock help center (not published)');
    expect(p.content.body).toBe(getDraft(id)!.draft!.markdown);

    await commitPublish({ previewId: p.id, userId: "u1", markGapAddressed: true });
    v = getDraft(id)!;
    expect(v.status).toBe("published");
    expect([...kbDrafts().values()].some((d) => d.body.startsWith("# Why an Automation stops running"))).toBe(true);
    expect(getGap(g)?.gap.status).toBe("addressed");
    expect(listDraftsForGap(g)).toHaveLength(1);
  });

  it("removing a claim re-renders the article and resets approval", async () => {
    const id = startDraftForGap(gapId(/custom field is deleted/));
    await runStoredDraft(id);
    await updateClaim(id, "C7", { removed: true });
    approveDraft(id);
    await updateClaim(id, "C2", { removed: true });
    const v = getDraft(id)!;
    expect(v.status).toBe("draft");
    expect(v.draft!.markdown).not.toContain("can't be undone");
    expect(v.draft!.markdown).not.toContain("Before you delete");
  });

  it("G2: an edit shows a diff against the current article and updates it on publish", async () => {
    const id = startDraftForGap(gapId(/LedgerLine/));
    await runStoredDraft(id);
    const v = getDraft(id)!;
    expect(v.draft?.mode).toBe("edit");
    expect(v.diff?.filter((d) => d.removed).map((d) => d.value).join("")).toContain("You never need to re-authorize the connection.");
    expect(v.diff?.filter((d) => d.added).map((d) => d.value).join("")).toContain("re-authorized every 180 days");
    approveDraft(id);
    const p = previewPublish(id, "u1");
    expect(p.kind).toBe("update_kb_draft");
    await commitPublish({ previewId: p.id, userId: "u1", markGapAddressed: false });
    expect(kbDrafts().get("kb-103")?.body).toContain("180 days");
  });

  it("can't publish before approval, and won't draft feature requests", async () => {
    const id = startDraftForGap(gapId(/Auto-assign/));
    await runStoredDraft(id);
    expect(() => previewPublish(id, "u1")).toThrow(/Approve/);
    expect(() => startDraftForGap(listGaps({ kind: "product" })[0]!.id)).toThrow(/Feature requests/);
  });
});
