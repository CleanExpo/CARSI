import { redirect } from 'next/navigation';

import { membershipRootRedirectTarget } from '@/lib/membership-root-redirect';

/**
 * Temporary redirect (LB-D1 / J05): natural `/membership` URL → enrolment checkout surface.
 */
export default async function MembershipRootPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  redirect(membershipRootRedirectTarget(await searchParams));
}