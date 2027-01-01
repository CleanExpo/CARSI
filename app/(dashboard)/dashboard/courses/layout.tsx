import { CourseBrowseProvider } from '@/components/lms/CourseBrowseContext';
import { getEntitlements } from '@/lib/server/entitlements';
import { getEnrollmentsForStudent } from '@/lib/server/learner-dashboard-data';
import { getServerSessionClaims } from '@/lib/server/session-server';

export default async function DashboardCoursesLayout({ children }: { children: React.ReactNode }) {
  const claims = await getServerSessionClaims();
  const dbReady = Boolean(claims?.sub && process.env.DATABASE_URL?.trim());
  const entitlements = dbReady
    ? await getEntitlements(claims!.sub)
    : { hasActiveMembership: false };
  const enrollments = dbReady ? await getEnrollmentsForStudent(claims!.sub) : [];

  return (
    <CourseBrowseProvider
      courseLinkBase="/dashboard/courses"
      enrolledSlugs={enrollments.map((e) => e.course_slug)}
      membershipIncludesCatalogue={entitlements.hasActiveMembership}
    >
      {children}
    </CourseBrowseProvider>
  );
}
