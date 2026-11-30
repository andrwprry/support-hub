import type { Ticket, TicketSummary, ToolResult } from "@/domain";
import type { TenantScope, TicketScope } from "@/scope/scope";
import type { WriteReceipt } from "../shared/writes";

/** Read-only help desk access. Safe to turn into agent tools. */
export interface HelpDeskReader {
  readonly connector: string;
  /** The ticket in scope, with its full thread including internal notes. */
  getTicket(scope: TicketScope): Promise<ToolResult<Ticket>>;
  /** Resolved tickets similar to the query, excluding the ticket in scope. Contact details are removed. */
  searchSimilarResolved(scope: TicketScope, query: string, opts?: { limit?: number }): Promise<ToolResult<TicketSummary[]>>;
}

/** Write access. Never given to an agent; called only by src/actions after confirmation. */
export interface HelpDeskWriter {
  addPrivateNote(ticketId: string, body: string): Promise<WriteReceipt>;
}

/** Ticket listing for the UI's ticket picker. App code only; never an agent tool. */
export interface HelpDeskLookup {
  listOpenTickets(scope: TenantScope): Promise<TicketSummary[]>;
}
