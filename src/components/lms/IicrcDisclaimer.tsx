import { APPROVED_FOR_IICRC_CECS, IICRC_DISCLAIMER } from '@/lib/iicrc/approved-wording';
import { isCecApplicationCourse } from '@/lib/iicrc/cec-application-courses';
import { isCecApprovedCourse } from '@/lib/seed/cec-approvals';
import { offeredCecHours } from '@/lib/server/course-cec-hours';
import { cn } from '@/lib/utils';

/**
 * The IICRC's disclaimer, for a course it has approved for CECs or that CARSI is applying for
 * (DECISIONS #63). It renders nothing for any other course, so a caller passes the slug and never
 * decides for itself.
 *
 * Whether it also says "not approved" follows the approval dates, not the status, because credit
 * does. A course on hold, or back on the application list for its renewal, still earns credit until
 * its approval ends and must not deny it; one whose approval has lapsed must say so, because the
 * IICRC's text speaks of "the approved status".
 *
 * Render it from server code only: it reads the approvals registry, which must not ship to the
 * browser. LearnCourseShell is a client component, so its page passes this in as `startNotice`.
 */
export function IicrcDisclaimer({ slug, className }: { slug: string; className?: string }) {
  const inForce = offeredCecHours(slug) !== null;
  if (!inForce && !isCecApprovedCourse(slug) && !isCecApplicationCourse(slug)) return null;
  return (
    <aside
      aria-label="IICRC disclaimer"
      className={cn(
        'max-w-2xl rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-700',
        className
      )}
    >
      {inForce ? null : (
        <p className="mb-2 font-semibold text-slate-800">
          This course is not currently {APPROVED_FOR_IICRC_CECS}.
        </p>
      )}
      <p>{IICRC_DISCLAIMER}</p>
    </aside>
  );
}
