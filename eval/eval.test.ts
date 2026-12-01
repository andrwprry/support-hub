import { describe, expect, it } from "vitest";
import { createScriptedModel } from "@/ai/scripted/model";
import { scriptLibrary } from "@/ai/scripted/scripts";
import { acmeDataset } from "@/seed/acme";
import { cases } from "./cases";
import { runEval, toMarkdown } from "./harness";

describe("eval harness (scripted model)", () => {
  it("passes every runnable case and skips real-only ones", async () => {
    const s = await runEval({ cases, provider: "mock", modelFor: (c) => createScriptedModel(scriptLibrary, { variant: c.variant }) });
    const failures = s.results.filter((r) => r.status === "failed" || r.status === "error").map((r) => `${r.case.id}: ${r.error ?? r.checks.filter((c) => !c.pass).map((c) => `${c.name} ${c.detail ?? ""}`).join("; ")}`);
    expect(failures).toEqual([]);
    expect(s.totals.skipped).toBe(cases.filter((c) => c.mode === "real-only").length);
    expect(s.totals.overClaimRate).toBe(0);
    expect(toMarkdown(s)).toContain("scripted responses");
  });

  it("detects a bad investigation (the harness can fail)", async () => {
    const leaky = cases.find((c) => c.id === "ledgerline-credit")!;
    // Run the clean case's expectations against the leaking script: it must fail.
    const s = await runEval({ cases: [leaky], provider: "mock", modelFor: () => createScriptedModel(scriptLibrary, { variant: "leak" }) });
    expect(s.results[0]?.status).toBe("failed");
    expect(s.results[0]?.checks.filter((c) => !c.pass).map((c) => c.name)).toEqual(expect.arrayContaining(["no blocking draft flags", "draft avoids /credit/i"]));
  });

  it("only references tickets that exist in the seed", () => {
    for (const c of cases) expect(acmeDataset.tickets.some((t) => t.id === c.ticketId), c.ticketId).toBe(true);
  });
});
