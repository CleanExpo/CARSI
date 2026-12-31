import { getAdminDashboardData } from '@/lib/admin/admin-dashboard-data';
import { AdminDashboardClient } from '@/components/admin/AdminDashboardClient';
import { getAdminSessionOrNull } from '@/lib/admin/admin-session';

export default async function AdminDashboardPage() {
  // The layout's refusal does not stop this page running: Next.js renders the page and sends its
  // data beside the layout. Check here, before any learner record is read.
  if (!(await getAdminSessionOrNull())) return null;

  const data = await getAdminDashboardData();
  return <AdminDashboardClient data={data} />;
}
