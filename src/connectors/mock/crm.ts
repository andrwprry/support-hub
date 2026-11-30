import type { Account, Company, SourceRefInput, ToolResult } from "@/domain";
import { Account as AccountSchema } from "@/domain";
import type { MockDataset } from "@/seed/types";
import type { TenantScope, TicketScope } from "@/scope/scope";
import type { CrmLookup, CrmReader } from "../crm/types";
import { systemClock, type Clock } from "../shared/clock";
import { NotFoundError, toolResult } from "../shared/result";
import { assertTenant, iso, requireAccount } from "./guards";

const CONNECTOR = "mock";

function renderAccount(a: Account): string {
  return [
    `Company: ${a.company.name} (${a.company.domain})`,
    `Plan: ${a.plan} · Lifecycle: ${a.lifecycle} · Health: ${a.health}`,
    `Owner: ${a.owner ? `${a.owner.name} (${a.owner.role})` : "none"}`,
    a.renewalDate ? `Renewal: ${a.renewalDate}` : null,
    `Contacts: ${a.contacts.map((c) => `${c.name}${c.title ? `, ${c.title}` : ""}`).join("; ") || "none"}`,
    `Deals: ${a.deals.map((d) => `${d.name} · ${d.stage} · ${d.amount} ${d.currency}`).join("; ") || "none"}`,
  ]
    .filter(Boolean)
    .join("\n");
}

export class MockCrm implements CrmReader, CrmLookup {
  readonly connector = CONNECTOR;
  constructor(private readonly ds: MockDataset, private readonly clock: Clock = systemClock) {}

  async getAccount(scope: TicketScope): Promise<ToolResult<Account>> {
    const id = requireAccount(this.ds, scope);
    const a = this.ds.accounts.find((x) => x.company.id === id);
    if (!a) throw new NotFoundError(`account ${id} not found`);
    const acct = AccountSchema.parse(a);
    const at = iso(this.clock());
    const base = { connector: CONNECTOR, visibility: "internal", retrievedAt: at } as const;
    return toolResult(acct, [
      { ref: { ...base, kind: "crm_record", externalId: acct.company.id, title: `CRM: ${acct.company.name}`, authoredBy: "system" } satisfies SourceRefInput, text: renderAccount(acct) },
      ...acct.notes.map((n) => ({
        ref: { ...base, kind: "crm_record", externalId: `${acct.company.id}#${n.id}`, title: `CRM note · ${n.author} · ${n.createdAt.slice(0, 10)}`, authoredBy: "staff" } satisfies SourceRefInput,
        text: `${n.author} at ${n.createdAt}:\n${n.body}`,
      })),
    ]);
  }

  async findCompany(scope: TenantScope, nameOrDomain: string): Promise<Company | null> {
    assertTenant(this.ds, scope);
    const q = nameOrDomain.trim().toLowerCase();
    return this.ds.accounts.find((a) => a.company.name.toLowerCase() === q || a.company.domain.toLowerCase() === q)?.company ?? null;
  }

  async listCompanies(scope: TenantScope): Promise<Company[]> {
    assertTenant(this.ds, scope);
    return this.ds.accounts.map((a) => a.company);
  }
}
