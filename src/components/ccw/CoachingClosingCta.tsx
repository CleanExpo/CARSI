import { BusinessCoachingMonthlySubscribe } from '@/components/ccw/BusinessCoachingMonthlySubscribe';
import {
  LANDING_DISPLAY_H2_CLASS,
  LANDING_EYEBROW_CLASS,
  LANDING_LEAD_CLASS,
  PUBLIC_SHELL_INNER_CLASS,
} from '@/components/landing/public-shell-width';
import { coachingSupportMailtoUrl } from '@/lib/coaching-portal/support-contact';

/** The page's last word is coaching. It used to close by selling the course catalogue. */
export function CoachingClosingCta({ checkoutEnabled }: { checkoutEnabled: boolean }) {
  return (
    <section
      aria-labelledby="coaching-closing-heading"
      className="border-t border-slate-200/70 bg-[#eef5fb] py-20 md:py-28"
    >
      <div className={`mx-auto max-w-2xl text-center ${PUBLIC_SHELL_INNER_CLASS}`}>
        <p className={LANDING_EYEBROW_CLASS}>Get started</p>
        <h2 id="coaching-closing-heading" className={`mt-4 ${LANDING_DISPLAY_H2_CLASS}`}>
          Make next month a planned one
        </h2>
        <p className={`mx-auto mt-5 max-w-lg ${LANDING_LEAD_CLASS}`}>
          Subscribe, tell Phill about your business in the coaching portal, and we book your first
          monthly session.
        </p>
        <BusinessCoachingMonthlySubscribe
          checkoutEnabled={checkoutEnabled}
          placement="closing"
          className="mx-auto mt-8 max-w-md"
        />
        <p className="mt-6 text-sm text-slate-600">
          Not sure it fits your business?{' '}
          <a
            href={coachingSupportMailtoUrl('Is Business Coaching right for me?')}
            className="font-medium text-[#146fc2] hover:underline"
          >
            Ask us first
          </a>
          .
        </p>
      </div>
    </section>
  );
}
