import { IndustryCourseSection } from '@/components/industries/IndustryCourseSection';
import { getPublicSiteUrl } from '@/lib/env/public-url';
import { buildIndustryCourseListSchema } from '@/lib/schema/industry-course-list';
import { SchemaMarkup } from '@/lib/schema/shared';
import { getIndustryCoursesBySlugs, getIndustryCoursesFromDb } from '@/lib/server/industry-courses';

interface IndustryRecommendedCoursesProps {
  industryName: string;
  disciplineList: string;
  disciplines?: string[];
  courseSlugs?: readonly string[];
  limitPerDiscipline?: number;
}

/**
 * Server component — recommended courses from Postgres by slug or topic filter, plus the same
 * courses as schema.org structured data tagged with this industry.
 */
export async function IndustryRecommendedCourses({
  industryName,
  disciplineList,
  disciplines = [],
  courseSlugs,
  limitPerDiscipline = 8,
}: IndustryRecommendedCoursesProps) {
  const courses = courseSlugs?.length
    ? await getIndustryCoursesBySlugs(courseSlugs)
    : await getIndustryCoursesFromDb(disciplines, limitPerDiscipline);

  const courseList = buildIndustryCourseListSchema({
    industryName,
    siteUrl: getPublicSiteUrl(),
    courses,
  });

  return (
    <>
      {courseList && <SchemaMarkup schema={courseList} />}
      <IndustryCourseSection
        industryName={industryName}
        disciplineList={disciplineList}
        courses={courses}
        initialTab={disciplines[0]}
        courseGridPreset="catalogue"
      />
    </>
  );
}
