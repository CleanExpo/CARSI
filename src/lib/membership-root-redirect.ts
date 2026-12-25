/**
 * LB-D1: `/membership` redirects to the canonical yearly membership enrolment surface.
 * Query parameters are preserved for campaign attribution.
 */
export function membershipRootRedirectTarget(
  searchParams: Record<string, string | string[] | undefined>,
): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const v of value) qs.append(key, v);
    } else {
      qs.set(key, value);
    }
  }
  const query = qs.toString();
  return query ? `/membership/enrol?${query}` : '/membership/enrol';
}