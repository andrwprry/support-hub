/** Returned by every Writer. Writers are only ever called from src/actions after a confirmed preview. */
export interface WriteReceipt {
  destination: string;
  externalId: string;
  committedAt: string;
}
