import { describe, expect, it } from "vitest";
import { CallSummary, TranscriptHit } from "@/domain";
import type { TicketScope } from "@/scope/scope";
import { expectWellFormed } from "../shared/contract-helpers";
import type { CallReader } from "./types";

export interface CallsContractInput {
  reader: () => CallReader;
  scope: TicketScope;
  noAccountScope: TicketScope;
  query: string;
  /** A query that only matches another account's calls. */
  otherAccountOnlyQuery: string;
  /** Call ids belonging to the account in scope. */
  ownCallIds: string[];
}

export function callReaderContract(name: string, c: CallsContractInput) {
  describe(`CallReader contract: ${name}`, () => {
    it("lists only the account's calls", async () => {
      const r = await c.reader().listCalls(c.scope);
      expectWellFormed(r);
      r.data.forEach((x) => CallSummary.parse(x));
      expect(r.data.map((x) => x.id).sort()).toEqual([...c.ownCallIds].sort());
    });

    it("returns exact quotes with speaker and date", async () => {
      const r = await c.reader().searchTranscripts(c.scope, c.query);
      expectWellFormed(r);
      expect(r.data.length).toBeGreaterThan(0);
      for (const h of r.data) {
        TranscriptHit.parse(h);
        expect(c.ownCallIds).toContain(h.callId);
        expect(r.text).toContain(h.quote);
      }
    });

    it("never returns another account's calls, and words empty results carefully", async () => {
      const r = await c.reader().searchTranscripts(c.scope, c.otherAccountOnlyQuery);
      expect(r.data).toEqual([]);
      expect(r.text).toMatch(/calls searched/);
      expect(r.text).not.toMatch(/never/i);
    });

    it("refuses when no account is in scope", async () => {
      await expect(c.reader().searchTranscripts(c.noAccountScope, c.query)).rejects.toThrow(/scope/);
    });
  });
}
