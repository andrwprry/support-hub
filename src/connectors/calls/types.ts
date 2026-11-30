import type { CallSummary, ToolResult, TranscriptHit } from "@/domain";
import type { TicketScope } from "@/scope/scope";

/**
 * Call recordings for the account in scope. Search is keyword-based, so an empty result means
 * "nothing found in the calls searched", never "this never happened".
 */
export interface CallReader {
  readonly connector: string;
  listCalls(scope: TicketScope, opts?: { limit?: number }): Promise<ToolResult<CallSummary[]>>;
  searchTranscripts(scope: TicketScope, query: string, opts?: { limit?: number }): Promise<ToolResult<TranscriptHit[]>>;
}
