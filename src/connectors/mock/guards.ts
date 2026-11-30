import type { MockDataset } from "@/seed/types";
import type { TenantScope, TicketScope } from "@/scope/scope";
import { ScopeError } from "../shared/result";

export function assertTenant(ds: MockDataset, scope: TenantScope) {
  if (scope.tenantId !== ds.tenantId) throw new ScopeError("tenant not in scope");
}

export function requireAccount(ds: MockDataset, scope: TicketScope): string {
  assertTenant(ds, scope);
  if (!scope.accountId) throw new ScopeError("no account in scope");
  return scope.accountId;
}

export const iso = (d: Date) => d.toISOString();
