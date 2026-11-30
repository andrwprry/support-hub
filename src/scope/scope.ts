/**
 * Scopes are created by app code, never by the model. Agent tools close over a scope,
 * so tool inputs never carry tenant or account ids.
 */
export interface TenantScope {
  readonly tenantId: string;
}

export interface TicketScope extends TenantScope {
  readonly ticketId: string;
  /** CRM company id, resolved by app code from the ticket before the agent starts. */
  readonly accountId: string | null;
}

export interface AppScope extends TenantScope {
  /** The account id inside the customer's application; null means "do not inspect". */
  readonly appAccountRef: string | null;
}

export interface InvestigationScope extends TicketScope, AppScope {
  readonly investigationId: string;
}
