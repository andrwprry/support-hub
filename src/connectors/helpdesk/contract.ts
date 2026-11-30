import { describe, expect, it } from "vitest";
import { Ticket, TicketSummary } from "@/domain";
import type { TicketScope } from "@/scope/scope";
import { CONTACT_PATTERN, expectWellFormed } from "../shared/contract-helpers";
import type { HelpDeskReader } from "./types";

export interface HelpDeskContractInput {
  reader: () => HelpDeskReader;
  scope: TicketScope;
  /** A scope whose ticket does not belong to its accountId. */
  mismatchedAccountScope: TicketScope;
  wrongTenantScope: TicketScope;
  similarQuery: string;
  unrelatedQuery: string;
}

export function helpDeskReaderContract(name: string, c: HelpDeskContractInput) {
  describe(`HelpDeskReader contract: ${name}`, () => {
    it("returns the ticket in scope with a source per message", async () => {
      const r = await c.reader().getTicket(c.scope);
      expect(Ticket.parse(r.data).id).toBe(c.scope.ticketId);
      expectWellFormed(r);
      expect(r.sources.length).toBe(r.data.messages.length + 1);
      const internal = r.data.messages.filter((m) => m.visibility === "internal").length;
      expect(r.sources.filter((s) => s.ref.kind === "internal_note").length).toBe(internal);
      for (const s of r.sources) expect(s.ref.visibility).toBe("internal");
    });

    it("refuses a ticket outside the account scope", async () => {
      await expect(c.reader().getTicket(c.mismatchedAccountScope)).rejects.toThrow(/scope/);
    });

    it("refuses another tenant", async () => {
      await expect(c.reader().getTicket(c.wrongTenantScope)).rejects.toThrow(/scope/);
      await expect(c.reader().searchSimilarResolved(c.wrongTenantScope, c.similarQuery)).rejects.toThrow(/scope/);
    });

    it("finds similar resolved tickets, excluding the current one", async () => {
      const r = await c.reader().searchSimilarResolved(c.scope, c.similarQuery, { limit: 3 });
      expectWellFormed(r);
      expect(r.data.length).toBeGreaterThan(0);
      expect(r.data.length).toBeLessThanOrEqual(3);
      for (const t of r.data) {
        TicketSummary.parse(t);
        expect(t.id).not.toBe(c.scope.ticketId);
        expect(["resolved", "closed"]).toContain(t.status);
      }
    });

    it("removes contact details from similar tickets (other customers' data)", async () => {
      const r = await c.reader().searchSimilarResolved(c.scope, c.similarQuery, { limit: 10 });
      expect(r.text).not.toMatch(CONTACT_PATTERN);
    });

    it("returns nothing for an unrelated query", async () => {
      const r = await c.reader().searchSimilarResolved(c.scope, c.unrelatedQuery);
      expect(r.data).toEqual([]);
      expect(r.text.length).toBeGreaterThan(0);
    });
  });
}
