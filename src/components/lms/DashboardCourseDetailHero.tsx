import { Award, BookOpen, Clock, Layers } from 'lucide-react';
import Link from 'next/link';

import { CourseThumbnail } from '@/components/lms/CourseThumbnail';
import { dash } from '@/lib/dashboard-light-ui';
import { courseDetail } from '@/lib/lms/dashboard-course-detail-ui';

export function DashboardCourseDetailHero({
  title,
  description,
  thumbnailUrl,
  cecHours,
  durationHours,
  lessonCount,
  moduleCount,
  level,
  category,
  isFree,
  memberIncluded,
}: {
  title: string;
  description: string | null;
  thumbnailUrl: string | null;
  cecHours?: string | null;
  durationHours?: string | null;
  lessonCount?: number | null;
  moduleCount?: number | null;
  level?: string | null;
  category?: string | null;
  isFree: boolean;
  memberIncluded: boolean;
}) {
  return (
    <header className={courseDetail.hero}>
      <div aria-hidden className={courseDetail.heroAccent} />
      <p className="relative mb-4">
        <Link
          href="/dashboard/courses"
          className="text-sm font-medium text-[#146fc2] hover:underline"
        >
          ← Back to catalogue
        </Link>
      </p>
      <div className="relative grid gap-8 lg:grid-cols-[minmax(0,1fr)_min(100%,280px)] lg:items-start">
        <div className="min-w-0 space-y-4">
          <p className={dash.eyebrow}>Course</p>
          <h1 className="text-3xl font-bold tracking-tight text-balance text-slate-900 sm:text-4xl">
            {title}
          </h1>
          {description ? (
            <p className="max-w-3xl text-base leading-relaxed text-slate-600">{description}</p>
          ) : null}
          <div className="flex flex-wrap gap-2 pt-1">
            {cecHours ? (
              <span className={courseDetail.statPill}>
                <Award className="h-3.5 w-3.5 text-[#146fc2]" aria-hidden />
                {cecHours} CEC
              </span>
            ) : null}
            {durationHours ? (
              <span className={courseDetail.statPill}>
                <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden />
                {durationHours} hours
              </span>
            ) : null}
            {lessonCount ? (
              <span className={courseDetail.statPill}>
                <BookOpen className="h-3.5 w-3.5 text-slate-400" aria-hidden />
                {lessonCount} lessons
              </span>
            ) : null}
            {moduleCount ? (
              <span className={courseDetail.statPill}>
                <Layers className="h-3.5 w-3.5 text-slate-400" aria-hidden />
                {moduleCount} modules
              </span>
            ) : null}
            {level ? <span className={courseDetail.statPill}>{level}</span> : null}
            {memberIncluded ? (
              <span className="rounded-full bg-sky-50 px-3 py-1.5 text-xs font-semibold text-[#146fc2] ring-1 ring-sky-200/80">
                Membership included
              </span>
            ) : isFree ? (
              <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700">
                Free course
              </span>
            ) : null}
          </div>
        </div>
        <div className="hidden overflow-hidden rounded-xl border border-slate-200/80 shadow-md lg:block">
          <CourseThumbnail
            src={thumbnailUrl}
            title={title}
            category={category}
            compact
            lessonCount={lessonCount}
            moduleCount={moduleCount}
            level={level}
            cecHoursLabel={cecHours}
            durationHours={durationHours}
            isFree={isFree}
          />
        </div>
      </div>
    </header>
  );
}
