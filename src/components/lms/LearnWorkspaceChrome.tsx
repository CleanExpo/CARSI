'use client';

import Link from 'next/link';

import { LearnerCourseProgress } from '@/components/lms/LearnerCourseProgress';
import { learnWs } from '@/lib/lms/learn-workspace-ui';

export function LearnWorkspaceChrome({
  courseTitle,
  courseSlug,
  percent,
  done,
  total,
}: {
  courseTitle: string;
  courseSlug: string;
  percent: number;
  done: number;
  total: number;
}) {
  return (
    <div className={learnWs.chrome}>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-1">
          <p className={learnWs.eyebrow}>Learning workspace</p>
          <Link
            href={`/dashboard/courses/${encodeURIComponent(courseSlug)}`}
            className="group inline-flex max-w-full flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-2"
          >
            <span className="truncate text-base font-semibold text-slate-900 transition group-hover:text-[#146fc2] group-hover:underline">
              {courseTitle}
            </span>
            <span className="shrink-0 text-sm font-medium text-slate-400 transition group-hover:text-[#146fc2]">
              Course home →
            </span>
          </Link>
        </div>
        <LearnerCourseProgress variant="compact" percent={percent} done={done} total={total} />
      </div>
    </div>
  );
}