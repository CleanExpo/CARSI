import type { CourseListItem } from '@/lib/course-list-item';

export type MemberCatalogueSnapshot = {
  publishedCount: number;
  enrolledCount: number;
  availableCount: number;
  illustrativeSavingsAud: number;
  featured: CourseListItem[];
};
