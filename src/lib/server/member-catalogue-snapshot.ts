import type { CourseListItem } from '@/lib/course-list-item';
import { getEntitlements } from '@/lib/server/entitlements';
import { getEnrollmentsForStudent } from '@/lib/server/learner-dashboard-data';
import { getDashboardCourseListItemsFromDatabase } from '@/lib/server/public-courses-list';
import type { MemberCatalogueSnapshot } from '@/types/member-catalogue-snapshot';

export type { MemberCatalogueSnapshot } from '@/types/member-catalogue-snapshot';

function priceAud(course: CourseListItem): number {
  const raw =
    typeof course.price_aud === 'string' ? parseFloat(course.price_aud) : course.price_aud;
  return Number.isFinite(raw) ? raw : 0;
}

export async function getMemberCatalogueSnapshot(
  enrolledSlugs: readonly string[]
): Promise<MemberCatalogueSnapshot> {
  const courses = await getDashboardCourseListItemsFromDatabase({
    status: 'published',
    role: 'student',
  });
  const enrolled = new Set(enrolledSlugs);
  const notEnrolled = courses.filter((c) => !enrolled.has(c.slug));

  let illustrativeSavingsAud = 0;
  for (const course of notEnrolled) {
    if (course.is_free) continue;
    const price = priceAud(course);
    if (price > 0) illustrativeSavingsAud += price;
  }

  const sorted = [...notEnrolled].sort((a, b) => {
    const pa = a.is_free ? 0 : priceAud(a);
    const pb = b.is_free ? 0 : priceAud(b);
    return pb - pa;
  });

  return {
    publishedCount: courses.length,
    enrolledCount: courses.filter((c) => enrolled.has(c.slug)).length,
    availableCount: notEnrolled.length,
    illustrativeSavingsAud: Math.round(illustrativeSavingsAud),
    featured: sorted.slice(0, 6),
  };
}

export async function getMemberCatalogueSnapshotForUser(
  userId: string
): Promise<MemberCatalogueSnapshot | null> {
  const entitlements = await getEntitlements(userId);
  if (!entitlements.hasActiveMembership) return null;
  const enrollments = await getEnrollmentsForStudent(userId);
  return getMemberCatalogueSnapshot(enrollments.map((e) => e.course_slug));
}
