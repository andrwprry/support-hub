import { z } from "zod";
import { Account, Article, CallSummary, Ticket } from "@/domain";

export const MockCall = CallSummary.extend({
  transcript: z.array(z.object({ speaker: z.string(), side: z.enum(["customer", "staff"]), text: z.string() })),
});
export type MockCall = z.infer<typeof MockCall>;

export const MockDataset = z.object({
  tenantId: z.string(),
  tickets: z.array(Ticket),
  articles: z.array(Article),
  accounts: z.array(Account),
  calls: z.array(MockCall),
});
export type MockDataset = z.infer<typeof MockDataset>;

/** Validates every record so bad seed data fails at load time, not mid-investigation. */
export function parseDataset(input: unknown): MockDataset {
  const ds = MockDataset.parse(input);
  const companyIds = new Set(ds.accounts.map((a) => a.company.id));
  for (const t of ds.tickets)
    if (t.companyId && !companyIds.has(t.companyId)) throw new Error(`ticket ${t.id} references unknown company ${t.companyId}`);
  for (const c of ds.calls)
    if (!companyIds.has(c.companyId)) throw new Error(`call ${c.id} references unknown company ${c.companyId}`);
  const ids = (xs: { id: string }[], what: string) => {
    const s = new Set<string>();
    for (const x of xs) {
      if (s.has(x.id)) throw new Error(`duplicate ${what} id ${x.id}`);
      s.add(x.id);
    }
  };
  ids(ds.tickets, "ticket");
  ids(ds.articles, "article");
  ids(ds.calls, "call");
  ids(ds.accounts.map((a) => a.company), "company");
  return ds;
}
