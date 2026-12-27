export function membershipStatusChipLabel(ent: {
  status: string | null;
  reason: 'active' | 'grace' | 'lapsed' | 'none' | 'unknown';
  cancelAtPeriodEnd: boolean;
}): string {
  if (ent.reason === 'grace') return 'Payment grace period';
  if (ent.status === 'trialing') return 'Free trial active';
  if (ent.cancelAtPeriodEnd) return 'Membership ending soon';
  return 'Yearly membership active';
}

export function formatIllustrativeMemberSavings(aud: number): string | null {
  if (!Number.isFinite(aud) || aud <= 0) return null;
  return new Intl.NumberFormat('en-AU', {
    style: 'currency',
    currency: 'AUD',
    maximumFractionDigits: 0,
  }).format(aud);
}
