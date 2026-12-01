/**
 * Deterministic citation resolution (Stage 2 §4.2). Runs after the model responds, outside the model:
 *  - cited ids not fetched in this investigation are dropped
 *  - a "retrieved" finding needs a verified quote from a cited source, otherwise it is shown as inferred
 *  - retrievedAt comes from the registry, never from the model
 */
import type { CitationStatus, Confidence, Finding, ModelFinding, SourceRef } from "@/domain";
import type { SourceRegistry } from "@/scope/registry";
import { containsQuote } from "./normalize";

interface Evidence {
  id: string;
  evidenceType: "retrieved" | "inferred";
  sourceIds: string[];
  quote?: string;
  basedOn: string[];
}

export type Resolved<T extends Evidence> = T & {
  sources: SourceRef[];
  citationStatus: CitationStatus;
  originalEvidenceType: T["evidenceType"];
  retrievedAt: string | null;
};

/** Resolves findings or article claims: same rules for both. */
export function resolveEvidence<T extends Evidence>(items: T[], registry: SourceRegistry): Resolved<T>[] {
  const seen = new Set<string>();
  return items.map((f) => {
    const valid = f.sourceIds.filter((id) => registry.get(id));
    const dropped = valid.length < f.sourceIds.length;
    const sources = valid.map((id) => registry.get(id)!) as SourceRef[];
    const basedOn = f.basedOn.filter((id) => seen.has(id));
    seen.add(f.id);

    let evidenceType = f.evidenceType;
    let citationStatus: CitationStatus;
    if (f.evidenceType === "retrieved") {
      if (valid.length === 0) {
        evidenceType = "inferred";
        citationStatus = "source_not_fetched";
      } else if (!f.quote || !valid.some((id) => registry.texts(id).some((t) => containsQuote(t, f.quote!)))) {
        evidenceType = "inferred";
        citationStatus = "quote_not_found";
      } else {
        citationStatus = "verified";
      }
    } else {
      citationStatus = dropped ? "source_not_fetched" : "not_applicable";
    }

    const times = sources.map((s) => s.retrievedAt).sort();
    return {
      ...f, sourceIds: valid, basedOn, sources, evidenceType, citationStatus,
      originalEvidenceType: f.evidenceType, retrievedAt: times[0] ?? null,
    };
  });
}

export function resolveFindings(findings: ModelFinding[], registry: SourceRegistry): Finding[] {
  return resolveEvidence(findings, registry);
}

/** Lowers the model's confidence when the evidence doesn't support it. Never raises it. */
export function capConfidence(claimed: Confidence, findings: Finding[]): Confidence {
  const order: Confidence[] = ["low", "medium", "high"];
  let cap: Confidence = "high";
  if (!findings.some((f) => f.citationStatus === "verified")) cap = "low";
  else if (findings.some((f) => f.originalEvidenceType === "retrieved" && f.evidenceType === "inferred")) cap = "medium";
  return order[Math.min(order.indexOf(claimed), order.indexOf(cap))]!;
}
