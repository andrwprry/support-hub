import type { SourceRefInput, Ticket, TicketMessage, TicketSummary, ToolResult } from "@/domain";
import { Ticket as TicketSchema, TicketSummary as TicketSummarySchema } from "@/domain";
import type { MockDataset } from "@/seed/types";
import type { TenantScope, TicketScope } from "@/scope/scope";
import type { HelpDeskLookup, HelpDeskReader, HelpDeskWriter } from "../helpdesk/types";
import { systemClock, type Clock } from "../shared/clock";
import { redactContactDetails } from "../shared/redact";
import { NotFoundError, ScopeError, toolResult } from "../shared/result";
import { rank } from "../shared/search";
import type { WriteReceipt } from "../shared/writes";
import { assertTenant, iso } from "./guards";

const CONNECTOR = "mock";

function renderMessage(m: TicketMessage): string {
  return `${m.author.name} (${m.author.kind}, ${m.visibility}) at ${m.createdAt}:\n${m.body}`;
}

function resolutionOf(t: Ticket): string | undefined {
  const staff = t.messages.filter((m) => m.author.kind === "staff");
  const last = staff.at(-1);
  return last ? redactContactDetails(last.body) : undefined;
}

export class MockHelpDesk implements HelpDeskReader, HelpDeskWriter, HelpDeskLookup {
  readonly connector = CONNECTOR;
  readonly notes: { ticketId: string; body: string; at: string }[] = [];

  constructor(private readonly ds: MockDataset, private readonly clock: Clock = systemClock) {}

  private find(id: string): Ticket {
    const t = this.ds.tickets.find((x) => x.id === id);
    if (!t) throw new NotFoundError(`ticket ${id} not found`);
    return t;
  }

  async getTicket(scope: TicketScope): Promise<ToolResult<Ticket>> {
    assertTenant(this.ds, scope);
    const t = TicketSchema.parse(this.find(scope.ticketId));
    if (scope.accountId && t.companyId !== scope.accountId) throw new ScopeError("ticket not in account scope");
    const at = iso(this.clock());
    const header: SourceRefInput = {
      kind: "ticket", connector: CONNECTOR, externalId: t.id, title: `Ticket ${t.id}: ${t.subject}`,
      visibility: "internal", authoredBy: "system", retrievedAt: at,
    };
    const sources = [
      { ref: header, text: `Subject: ${t.subject}\nStatus: ${t.status}\nPriority: ${t.priority}\nRequester: ${t.requester.name}\nTags: ${t.tags.join(", ")}` },
      ...t.messages.map((m) => ({
        ref: {
          kind: m.visibility === "internal" ? "internal_note" : "ticket_message",
          connector: CONNECTOR, externalId: `${t.id}#${m.id}`,
          title: `Ticket ${t.id} · ${m.author.name} · ${m.createdAt.slice(0, 10)}`,
          visibility: "internal", authoredBy: m.author.kind, retrievedAt: at,
        } satisfies SourceRefInput,
        text: renderMessage(m),
      })),
    ];
    return toolResult(t, sources);
  }

  async searchSimilarResolved(scope: TicketScope, query: string, opts?: { limit?: number }): Promise<ToolResult<TicketSummary[]>> {
    assertTenant(this.ds, scope);
    const limit = Math.min(opts?.limit ?? 5, 10);
    const candidates = this.ds.tickets.filter(
      (t) => t.id !== scope.ticketId && (t.status === "resolved" || t.status === "closed"),
    );
    const hits = rank(candidates, query, (t) => `${t.subject} ${t.messages.map((m) => m.body).join(" ")}`).slice(0, limit);
    const at = iso(this.clock());
    const data = hits.map((t) =>
      TicketSummarySchema.parse({
        id: t.id, subject: redactContactDetails(t.subject), status: t.status, productArea: t.productArea,
        tags: t.tags, resolutionExcerpt: resolutionOf(t), updatedAt: t.updatedAt,
      }),
    );
    const sources = data.map((s) => ({
      ref: {
        kind: "ticket", connector: CONNECTOR, externalId: s.id, title: `Resolved ticket ${s.id}: ${s.subject}`,
        visibility: "internal", authoredBy: "staff", retrievedAt: at,
      } satisfies SourceRefInput,
      text: `Subject: ${s.subject}\nStatus: ${s.status}\nResolution: ${s.resolutionExcerpt ?? "(none recorded)"}`,
    }));
    return toolResult(data, sources, `Similar resolved tickets for "${query}": ${data.length} found.`);
  }

  async addPrivateNote(ticketId: string, body: string): Promise<WriteReceipt> {
    this.find(ticketId);
    const at = iso(this.clock());
    this.notes.push({ ticketId, body, at });
    return { destination: `mock help desk ticket ${ticketId}`, externalId: `${ticketId}#note-${this.notes.length}`, committedAt: at };
  }

  async listOpenTickets(scope: TenantScope): Promise<TicketSummary[]> {
    assertTenant(this.ds, scope);
    return this.ds.tickets
      .filter((t) => t.status === "open" || t.status === "pending")
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((t) => TicketSummarySchema.parse({ id: t.id, subject: t.subject, status: t.status, productArea: t.productArea, tags: t.tags, updatedAt: t.updatedAt }));
  }
}
