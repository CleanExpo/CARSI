import { notFound } from 'next/navigation';

import { AdminUserDetailClient } from '@/components/admin/AdminUserDetailClient';
import { getAdminSessionOrNull } from '@/lib/admin/admin-session';
import { getAdminUserDetail } from '@/lib/admin/admin-user-progress';

type Props = { params: Promise<{ userId: string }> };

export default async function AdminUserDetailPage({ params }: Props) {
  // The layout's refusal does not stop this page running: Next.js renders the page and sends its
  // data beside the layout. Check here, before any learner record is read.
  if (!(await getAdminSessionOrNull())) return null;

  const { userId } = await params;
  const detail = await getAdminUserDetail(userId);
  if (!detail) notFound();

  return (
    <AdminUserDetailClient
      user={detail.user}
      roleNames={detail.roleNames}
      catalogCourses={detail.catalogCourses}
    />
  );
}
