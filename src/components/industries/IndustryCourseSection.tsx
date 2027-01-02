import { CourseGrid } from '@/components/lms/CourseGrid';
import { PageSection } from '@/components/marketing/page/PageSection';
import { industryNameInSentence } from '@/lib/marketing/industry-name';

interface Course {
  id: string;
  slug: string;
  title: string;
  short_description?: string | null;
  price_aud: number | string;
  is_free?: boolean;
  discipline?: string | null;
  thumbnail_url?: string | null;
}

interface IndustryCourseSectionProps {
  industryName: string;
  disciplineList: string;
  courses: Course[];
  initialTab?: string;
  /** Shown below the grid when publishable but the live list is empty. */
  emptyLiveCoursesNote?: string;
  /** Use embedded grid on role guides (no topic tabs, visible cards without motion fade-in). */
  courseGridPreset?: 'catalogue' | 'embedded';
}

export function IndustryCourseSection({
  industryName,
  disciplineList,
  courses,
  initialTab,
  emptyLiveCoursesNote,
  courseGridPreset = 'embedded',
}: IndustryCourseSectionProps) {
  const defaultTab =
    initialTab && courses.some((c) => (c.discipline ?? '').toUpperCase().includes(initialTab))
      ? initialTab
      : 'All';

  return (
    <PageSection
      id="industry-courses"
      title={`${disciplineList} for ${industryNameInSentence(industryName).replace(/ industry$/, '')}`}
      lead="Open a course to check its outcomes and enrolment details. Where the IICRC has approved a course, its CEC hours are shown on the course page."
      size="md"
    >
      <CourseGrid
        courses={courses}
        initialTab={defaultTab}
        surface="light"
        preset={courseGridPreset}
        cardVariant={courseGridPreset === 'catalogue' ? 'photo' : 'catalog'}
      />
      {courses.length === 0 && emptyLiveCoursesNote ? (
        <p className="mt-8 max-w-2xl rounded-[1.5rem] bg-[#e6f0fb] px-6 py-5 text-base leading-relaxed text-slate-900">
          {emptyLiveCoursesNote}
        </p>
      ) : null}
    </PageSection>
  );
}
