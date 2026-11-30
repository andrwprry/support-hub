import type { Account, Company, ToolResult } from "@/domain";
import type { TenantScope, TicketScope } from "@/scope/scope";

export interface CrmReader {
  readonly connector: string;
  /** The account in scope. Agent-safe: the account comes from the scope, not the model. */
  getAccount(scope: TicketScope): Promise<ToolResult<Account>>;
}

/** Free-form company lookup. App code only (prefetch); never exposed as an agent tool. */
export interface CrmLookup {
  findCompany(scope: TenantScope, nameOrDomain: string): Promise<Company | null>;
  /** All companies, so guardrails can spot other customers' names in drafts. */
  listCompanies(scope: TenantScope): Promise<Company[]>;
}
