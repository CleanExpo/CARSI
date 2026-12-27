import { APPROVED_FOR_IICRC_CECS, IICRC_DISCLAIMER } from '@/lib/iicrc/approved-wording';
import { isCecApplicationCourse } from '@/lib/iicrc/cec-application-courses';
import { isCecApprovedCourse } from '@/lib/seed/cec-approvals';
import { cn } from '@/lib/utils';

/**
 * The IICRC's disclaimer, for a course it has approved for CECs or that CARSI is applying for
 * (DECISIONS #63). It renders nothing for any other course, so a caller passes the slug and never
 * decides for itself. An applied course also says it is not approved, because the IICRC's text
 * speaks of "the approved status".
 *
 * Render it from server code only: it reads the approvals registry, which must not ship to the
 * browser. LearnCourseShell is a client component, so its page passes this in as `startNotice`.
 */
export function IicrcDisclaimer({ slug, className }: { slug: string; className?: string }) {
  const approved = isCecApprovedCourse(slug);
  if (!approved && !isCecApplicationCourse(slug)) return null;
  return (
    <aside
      aria-label="IICRC disclaimer"
      className={cn(
        'max-w-2xl rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-700',
        className
      )}
    >
      {approved ? null : (
        <p className="mb-2 font-semibold text-slate-800">
          This course is not currently {APPROVED_FOR_IICRC_CECS}.
        </p>
      )}
      <p>{IICRC_DISCLAIMER}</p>
    </aside>
  );
}
