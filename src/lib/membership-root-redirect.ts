/**
 * Legacy helper: some flows still need a membership landing URL with query preserved.
 * The marketing page lives at `/membership`; checkout entry remains `/membership/enrol`.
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
  return query ? `/membership?${query}` : '/membership';
}