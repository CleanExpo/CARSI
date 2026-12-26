import { redirect } from 'next/navigation';

import { YEARLY_MEMBERSHIP_HREF } from '@/lib/membership-marketing';

/** Legacy URL — permanent alias to the yearly membership marketing page. */
export default async function SubscribeRedirectPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(sp)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const v of value) qs.append(key, v);
    } else {
      qs.set(key, value);
    }
  }
  const query = qs.toString();
  redirect(query ? `${YEARLY_MEMBERSHIP_HREF}?${query}` : YEARLY_MEMBERSHIP_HREF);
}