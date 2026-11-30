import type { CallSummary, SourceRefInput, ToolResult, TranscriptHit } from "@/domain";
import type { MockDataset } from "@/seed/types";
import type { TicketScope } from "@/scope/scope";
import type { CallReader } from "../calls/types";
import { systemClock, type Clock } from "../shared/clock";
import { toolResult } from "../shared/result";
import { keywordScore } from "../shared/search";
import { iso, requireAccount } from "./guards";

const CONNECTOR = "mock";

export class MockCalls implements CallReader {
  readonly connector = CONNECTOR;
  constructor(private readonly ds: MockDataset, private readonly clock: Clock = systemClock) {}

  private callsFor(scope: TicketScope) {
    const id = requireAccount(this.ds, scope);
    return this.ds.calls.filter((c) => c.companyId === id).sort((a, b) => b.date.localeCompare(a.date));
  }

  async listCalls(scope: TicketScope, opts?: { limit?: number }): Promise<ToolResult<CallSummary[]>> {
    const calls = this.callsFor(scope).slice(0, Math.min(opts?.limit ?? 10, 20));
    const at = iso(this.clock());
    const data: CallSummary[] = calls.map(({ transcript: _t, ...c }) => c);
    return toolResult(
      data,
      data.map((c) => ({
        ref: { kind: "call_transcript", connector: CONNECTOR, externalId: c.id, title: `Call: ${c.title} · ${c.date.slice(0, 10)}`, visibility: "internal", authoredBy: "system", retrievedAt: at } satisfies SourceRefInput,
        text: `Summary: ${c.summary}\nAction items: ${c.actionItems.join("; ") || "none"}`,
      })),
      `${data.length} calls for this account.`,
    );
  }

  async searchTranscripts(scope: TicketScope, query: string, opts?: { limit?: number }): Promise<ToolResult<TranscriptHit[]>> {
    const calls = this.callsFor(scope);
    const limit = Math.min(opts?.limit ?? 8, 20);
    const at = iso(this.clock());
    const hits: TranscriptHit[] = calls
      .flatMap((c) =>
        c.transcript.map((l, line) => ({
          score: keywordScore(query, l.text),
          hit: { callId: c.id, callTitle: c.title, date: c.date, speaker: l.speaker, speakerSide: l.side, quote: l.text, line },
        })),
      )
      .filter((x) => x.score >= 0.34)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((x) => x.hit);
    const header =
      hits.length === 0
        ? `Nothing found for "${query}" in the ${calls.length} calls searched (keyword search).`
        : `${hits.length} matches for "${query}" in the ${calls.length} calls searched.`;
    return toolResult(
      hits,
      hits.map((h) => ({
        ref: {
          kind: "call_transcript", connector: CONNECTOR, externalId: `${h.callId}#L${h.line}`,
          title: `Call: ${h.callTitle} · ${h.date.slice(0, 10)} · ${h.speaker}`, visibility: "internal",
          authoredBy: h.speakerSide === "staff" ? "staff" : "customer", retrievedAt: at,
        } satisfies SourceRefInput,
        text: `${h.speaker} (${h.speakerSide}): "${h.quote}"`,
      })),
      header,
    );
  }
}
