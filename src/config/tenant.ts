/**
 * Per-tenant settings. One hard-coded tenant in the prototype (the Acme Field Ops demo);
 * this becomes a settings table when there are real customers.
 */
export interface TenantSettings {
  companyName: string;
  /** Public help center URL prefix: the only links allowed in customer drafts. */
  helpCenterPublicPrefix: string;
}

export const TENANT_SETTINGS: TenantSettings = {
  companyName: "Acme Field Ops",
  helpCenterPublicPrefix: "https://help.acmefieldops.example/articles/",
};
