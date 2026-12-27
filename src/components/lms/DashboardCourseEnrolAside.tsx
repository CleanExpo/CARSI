import Link from 'next/link';

import { EnrolButton } from '@/components/lms/EnrolButton';
import type { PrerequisiteLink } from '@/components/lms/PrerequisiteLockNotice';
import { PrerequisiteLockNotice } from '@/components/lms/PrerequisiteLockNotice';
import { dash } from '@/lib/dashboard-light-ui';
import type { CourseDetailPrimary } from '@/lib/learner-course-cta';
import { courseDetail } from '@/lib/lms/dashboard-course-detail-ui';
import {
  MEMBER_COURSE_DETAIL_HINT,
  MEMBER_COURSE_INCLUDED_LABEL,
} from '@/lib/lms/member-catalogue-ux';

export function DashboardCourseEnrolAside({
  memberCoversCourse,
  priceLabel,
  statusHint,
  action,
  learnHref,
  slug,
  priceNum,
  isFree,
  catalogueIncluded,
  prerequisites,
  prerequisiteBlock,
  completionPercent,
}: {
  memberCoversCourse: boolean;
  priceLabel: string;
  statusHint: string;
  action: CourseDetailPrimary;
  learnHref: string;
  slug: string;
  priceNum: number;
  isFree: boolean;
  catalogueIncluded: boolean;
  prerequisites?: PrerequisiteLink[];
  prerequisiteBlock: {
    prerequisites: PrerequisiteLink[];
    detail?: string;
  } | null;
  completionPercent: number;
}) {
  return (
    <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
      <div className={courseDetail.asideCard}>
        {memberCoversCourse ? (
          <p className={courseDetail.includedBadge}>{MEMBER_COURSE_INCLUDED_LABEL}</p>
        ) : (
          <p className="text-3xl font-semibold tracking-tight text-slate-900">{priceLabel}</p>
        )}
        <p className="mt-2 text-sm leading-relaxed text-slate-600">{statusHint}</p>

        {action === 'continue' && completionPercent > 0 ? (
          <div className="mt-4">
            <div className="mb-1 flex justify-between text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
              <span>Your progress</span>
              <span className="text-slate-600 tabular-nums">{completionPercent}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#2490ed] to-sky-400 transition-[width]"
                style={{ width: `${Math.min(100, completionPercent)}%` }}
              />
            </div>
          </div>
        ) : null}

        <div className="mt-6">
          {prerequisiteBlock && prerequisiteBlock.prerequisites.length > 0 ? (
            <PrerequisiteLockNotice prerequisites={prerequisiteBlock.prerequisites} />
          ) : prerequisiteBlock ? (
            <p className="text-sm text-slate-700">{prerequisiteBlock.detail}</p>
          ) : action === 'enrol' ? (
            <EnrolButton
              slug={slug}
              priceAud={priceNum}
              isFree={isFree}
              catalogueIncluded={catalogueIncluded}
              prerequisites={prerequisites}
            />
          ) : (
            <Link
              href={learnHref}
              className={`${dash.btnPrimary} w-full justify-center rounded-full px-6 py-3 text-base`}
            >
              {action === 'start'
                ? 'Start course'
                : action === 'continue'
                  ? 'Continue course'
                  : 'View course'}
            </Link>
          )}
        </div>

        {memberCoversCourse && action === 'enrol' ? (
          <p className="mt-4 text-xs leading-relaxed text-slate-500">{MEMBER_COURSE_DETAIL_HINT}</p>
        ) : null}
      </div>
    </aside>
  );
}
