import { BusinessCoachingMonthlySubscribe } from '@/components/ccw/BusinessCoachingMonthlySubscribe';
import { PUBLIC_SHELL_INNER_CLASS } from '@/components/landing/public-shell-width';
import { coachingSupportMailtoUrl } from '@/lib/coaching-portal/support-contact';

/** The page's last word is coaching. It used to close by selling the course catalogue. */
export function CoachingClosingCta({ checkoutEnabled }: { checkoutEnabled: boolean }) {
  return (
    <section aria-labelledby="coaching-closing-heading" className="bg-[#146fc2] py-20 md:py-28">
      <div
        className={`${PUBLIC_SHELL_INNER_CLASS} grid gap-10 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-end lg:gap-20`}
      >
        <h2
          id="coaching-closing-heading"
          className="font-[family-name:var(--font-display)] text-[2.7rem] leading-[1] font-semibold tracking-[-0.035em] text-balance text-white md:text-[5.2rem]"
        >
          Make next month a planned one
        </h2>
        <div>
          <p className="text-base leading-relaxed text-white md:text-lg">
            Subscribe, tell Phill about your business in the coaching portal, and we book your first
            monthly session.
          </p>
          <div className="mt-7 rounded-[1.5rem] bg-white p-6">
            <BusinessCoachingMonthlySubscribe
              checkoutEnabled={checkoutEnabled}
              placement="closing"
            />
          </div>
          <p className="mt-5 text-base text-white">
            Not sure it fits your business?{' '}
            <a
              href={coachingSupportMailtoUrl('Is Business Coaching right for me?')}
              className="font-semibold underline underline-offset-4"
            >
              Ask us first
            </a>
            .
          </p>
        </div>
      </div>
    </section>
  );
}
