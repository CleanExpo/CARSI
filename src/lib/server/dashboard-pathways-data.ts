import { prisma } from '@/lib/prisma';
import {
  getPathwayProgressForStudent,
  type PathwayProgressRow,
} from '@/lib/server/pathway-progress';

export type DashboardPathwayCatalogItem = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  iicrc_discipline: string | null;
  target_certification: string | null;
  estimated_hours: number | null;
  course_count: number;
};

export type DashboardPathwaysPayload = {
  catalog: DashboardPathwayCatalogItem[];
  progress: PathwayProgressRow[];
};

export async function getPublishedPathwaysCatalog(): Promise<DashboardPathwayCatalogItem[]> {
  if (!process.env.DATABASE_URL?.trim()) return [];

  const rows = await prisma.lmsLearningPathway.findMany({
    where: { isPublished: true },
    orderBy: { orderIndex: 'asc' },
    include: { _count: { select: { courses: true } } },
  });

  return rows.map((p) => ({
    id: p.id,
    slug: p.slug,
    title: p.title,
    description: p.description,
    iicrc_discipline: p.iicrcDiscipline,
    target_certification: p.targetCertification,
    estimated_hours: p.estimatedHours,
    course_count: p._count.courses,
  }));
}

export async function getDashboardPathwaysForStudent(
  studentId: string | null | undefined
): Promise<DashboardPathwaysPayload> {
  const catalog = await getPublishedPathwaysCatalog();
  if (!studentId || !process.env.DATABASE_URL?.trim()) {
    return { catalog, progress: [] };
  }

  const progress = await getPathwayProgressForStudent(studentId);
  return { catalog, progress };
}

export function progressForSlug(
  progress: PathwayProgressRow[],
  slug: string
): PathwayProgressRow | undefined {
  return progress.find((p) => p.slug === slug);
}

export function isPathwayActive(row: PathwayProgressRow): boolean {
  return row.progress_percent > 0 || (row.courses ?? []).some((c) => c.enrolled);
}

export function nextCourseInPathway(
  row: PathwayProgressRow
): PathwayProgressRow['courses'][0] | null {
  const ordered = [...(row.courses ?? [])].sort((a, b) => a.order_index - b.order_index);
  return (
    ordered.find((c) => c.enrolled && !c.completed) ?? ordered.find((c) => !c.enrolled) ?? null
  );
}
