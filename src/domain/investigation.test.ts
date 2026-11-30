import { describe, expect, it } from "vitest";
import { ModelInvestigationOutput } from "./investigation";

const valid = {
  outcome: "check_configuration",
  confidence: "medium",
  summary: "Automation not triggering.",
  findings: [
    { id: "F1", statement: "Condition references Certification Level.", evidenceType: "retrieved", sourceIds: ["S1"], quote: "field: certification_level", basedOn: [] },
    { id: "F2", statement: "The field was deleted, so the condition never matches.", evidenceType: "inferred", sourceIds: [], basedOn: ["F1"] },
  ],
  verifyBeforeReplying: [{ item: "Confirm intended trigger", relatedFindings: ["F2"] }],
  unknowns: [],
  checklist: [{ step: "Recreate or remap the field", priority: 1, relatedFindings: ["F1"] }],
  draft: { body: "Hi...", reliesOn: ["F1", "F2"] },
  commitments: [],
  gapCandidates: [],
  configurationFindings: ["F1"],
};

describe("ModelInvestigationOutput", () => {
  it("accepts a consistent result", () => {
    const r = ModelInvestigationOutput.safeParse(valid);
    expect(r.error?.issues).toBeUndefined();
  });

  it("rejects references to unknown findings", () => {
    const r = ModelInvestigationOutput.safeParse({ ...valid, draft: { body: "x", reliesOn: ["F9"] } });
    expect(r.success).toBe(false);
  });

  it("rejects basedOn pointing forward", () => {
    const [f1, f2] = valid.findings;
    const r = ModelInvestigationOutput.safeParse({
      ...valid,
      findings: [{ ...f2!, id: "F1", basedOn: ["F2"] }, { ...f1!, id: "F2" }],
    });
    expect(r.success).toBe(false);
  });

  it("rejects duplicate finding ids", () => {
    const r = ModelInvestigationOutput.safeParse({ ...valid, findings: [valid.findings[0], valid.findings[0]] });
    expect(r.success).toBe(false);
  });

  it("caps list sizes", () => {
    const many = Array.from({ length: 31 }, (_, i) => ({ ...valid.findings[0]!, id: `F${i + 1}` }));
    expect(ModelInvestigationOutput.safeParse({ ...valid, findings: many }).success).toBe(false);
  });
});
