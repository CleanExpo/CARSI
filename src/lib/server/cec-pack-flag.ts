/**
 * CARSI Renewal Pack — feature flag.
 *
 * DARK by default: the page is a 404 and checkout refuses until `CEC_RENEWAL_PACK_ENABLED=true`
 * (or `1`). Only selling is switched: a pack that was paid for is always fulfilled, confirmed and
 * refundable, so turning the flag off can never strand a buyer. Read at request time, server-only.
 */
export function isCecRenewalPackEnabled(): boolean {
  const value = process.env.CEC_RENEWAL_PACK_ENABLED?.trim().toLowerCase();
  return value === 'true' || value === '1';
}
