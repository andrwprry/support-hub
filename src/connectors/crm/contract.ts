import { describe, expect, it } from "vitest";
import { Account } from "@/domain";
import type { TicketScope } from "@/scope/scope";
import { expectWellFormed } from "../shared/contract-helpers";
import type { CrmReader } from "./types";

export interface CrmContractInput {
  reader: () => CrmReader;
  scope: TicketScope;
  noAccountScope: TicketScope;
  wrongTenantScope: TicketScope;
}

export function crmReaderContract(name: string, c: CrmContractInput) {
  describe(`CrmReader contract: ${name}`, () => {
    it("returns exactly the account in scope", async () => {
      const r = await c.reader().getAccount(c.scope);
      expectWellFormed(r);
      expect(Account.parse(r.data).company.id).toBe(c.scope.accountId);
    });

    it("marks CRM sources internal (deal data must never be shareable)", async () => {
      const r = await c.reader().getAccount(c.scope);
      for (const s of r.sources) expect(s.ref.visibility).toBe("internal");
    });

    it("refuses when no account is in scope", async () => {
      await expect(c.reader().getAccount(c.noAccountScope)).rejects.toThrow(/scope/);
    });

    it("refuses another tenant", async () => {
      await expect(c.reader().getAccount(c.wrongTenantScope)).rejects.toThrow(/scope/);
    });
  });
}
