import { Suspense } from 'react';

import { AdminUsersClient } from '@/components/admin/AdminUsersClient';
import { getAdminDashboardData } from '@/lib/admin/admin-dashboard-data';
import { getAdminSessionOrNull } from '@/lib/admin/admin-session';

export default async function AdminUsersPage() {
  // The layout's refusal does not stop this page running: Next.js renders the page and sends its
  // data beside the layout. Check here, before any learner record is read.
  if (!(await getAdminSessionOrNull())) return null;

  const data = await getAdminDashboardData();
  return (
    <Suspense>
      <AdminUsersClient users={data.users} />
    </Suspense>
  );
}
