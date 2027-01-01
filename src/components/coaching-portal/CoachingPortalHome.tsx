'use client';

import Link from 'next/link';

import { BusinessCoachingMonthlySubscribe } from '@/components/ccw/BusinessCoachingMonthlySubscribe';
import {
  coachingCard,
  coachingCardTitle,
  coachingMuted,
  coachingPage,
  coachingPrimaryBtn,
  coachingSecondaryBtn,
} from '@/components/coaching-portal/coaching-ui';
import { CoachingBillingButton } from '@/components/coaching-portal/CoachingBillingButton';
import { SessionTime } from '@/components/coaching-portal/SessionTime';
import { CoachingCheckInCard } from '@/components/coaching-portal/CoachingAccountability';
import { CoachingAskCoachPanel } from '@/components/coaching-portal/CoachingAskCoachPanel';
import { CoachingOnboardingStatusBar } from '@/components/coaching-portal/CoachingOnboardingStatusBar';
import { CoachingPaymentDueNotice } from '@/components/coaching-portal/CoachingPaymentDueNotice';
import { useCoachingPortal } from '@/components/coaching-portal/CoachingPortalContext';
import { CoachingCoachChapterCard } from '@/components/coaching-portal/visual/CoachingCoachChapterCard';
import { CoachingFeatureSpotlight } from '@/components/coaching-portal/visual/CoachingFeatureSpotlight';
import { CoachingMonthSummaryCard } from '@/components/coaching-portal/visual/CoachingMonthSummaryCard';
import { CoachingPageHeader } from '@/components/coaching-portal/visual/CoachingPageHeader';
import { CoachingQuickLinks } from '@/components/coaching-portal/visual/CoachingQuickLinks';
import { buildCoachingHomeMonthSummary } from '@/lib/coaching-portal/coaching-home-month-summary';
import { coachingHomeQuickLinks } from '@/lib/coaching-portal/coaching-home-quick-links';
import {
  COACHING_SUPPORT_EMAIL,
  coachingSupportMailtoUrl,
} from '@/lib/coaching-portal/support-contact';
import { coachingPortalPath } from '@/lib/coaching-portal/coaching-portal-paths';
import { CheckCircle2, Circle, Megaphone } from 'lucide-react';

function LockedHome() {
  const { access, checkoutEnabled } = useCoachingPortal();

  // Their subscription is still open at Stripe: fix the payment, never subscribe a second time.
  if (access.subscription?.paymentDue && access.subscription.canManageBilling) {
    return (
      <div className={coachingPage} data-testid="coaching-home-payment-due">
        <div className={coachingCard}>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Your coaching is paused
          </h1>
          <p className={`mt-2 ${coachingMuted}`}>
            Your latest payment is not settled, so your workspace is locked for now. Your plan,
            actions and session notes are saved. Update your card and everything opens again.
          </p>
          <CoachingBillingButton className="mt-6" label="Update payment method" />
          <p className={`mt-4 text-xs ${coachingMuted}`}>
            Think this is a mistake? Email{' '}
            <a href={coachingSupportMailtoUrl('Business Coaching payment')} className="underline">
              {COACHING_SUPPORT_EMAIL}
            </a>
            .
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={coachingPage}>
      <div className={coachingCard}>
        <h1 className="text-2xl font-semibold tracking-tight text-white">
          Business Coaching Workspace
        </h1>
        <p className={`mt-2 ${coachingMuted}`}>
          Subscribe to unlock your plan, actions, sessions, and resources — separate from the course
          catalogue.
        </p>
        <div className="mt-6 max-w-sm">
          <BusinessCoachingMonthlySubscribe checkoutEnabled={checkoutEnabled} />
        </div>
        <Link href={access.subscribeUrl} className={`mt-4 inline-flex ${coachingSecondaryBtn}`}>
          View programme
        </Link>
      </div>
    </div>
  );
}

function OnboardingChecklist() {
  const { onboarding, welcomeMessage, user } = useCoachingPortal();
  return (
    <div className={coachingPage} data-testid="coaching-home-onboarding">
      <CoachingPageHeader
        eyebrow="Welcome back"
        title={`Welcome back, ${user.firstName}`}
        description={welcomeMessage}
        testId="coaching-home-onboarding-header"
      />

      <CoachingOnboardingStatusBar />

      <section className={coachingCard}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className={coachingCardTitle}>Let&apos;s get you started</h2>
            <p className={`mt-1 ${coachingMuted}`}>
              {onboarding.completedCount} of {onboarding.steps.length} steps complete
            </p>
          </div>
          <div
            className="h-2 w-full max-w-[200px] overflow-hidden rounded-full bg-white/10 sm:w-48"
            role="progressbar"
            aria-valuenow={onboarding.completedCount}
            aria-valuemin={0}
            aria-valuemax={onboarding.steps.length}
          >
            <div
              className="h-full rounded-full bg-[#146fc2] transition-all"
              style={{
                width: `${(onboarding.completedCount / onboarding.steps.length) * 100}%`,
              }}
            />
          </div>
        </div>

        <ol className="mt-8 space-y-4">
          {onboarding.steps.map((step, index) => (
            <li
              key={step.id}
              className="flex flex-col gap-4 rounded-lg border border-white/[0.06] bg-white/[0.03] p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex gap-3">
                {step.complete ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" aria-hidden />
                ) : (
                  <Circle className="mt-0.5 h-5 w-5 shrink-0 text-slate-500" aria-hidden />
                )}
                <div>
                  <p className="text-sm font-semibold text-white">
                    Step {index + 1}: {step.title}
                  </p>
                  <p className={`mt-1 ${coachingMuted}`}>{step.description}</p>
                </div>
              </div>
              {!step.complete ? (
                <Link href={step.href} className={coachingPrimaryBtn}>
                  Continue
                </Link>
              ) : (
                <span className="text-xs font-semibold tracking-wide text-emerald-400/90 uppercase">
                  Complete
                </span>
              )}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function AssessmentPendingHome() {
  const { user, welcomeMessage, assessment } = useCoachingPortal();
  const reviewed = assessment.status === 'reviewed';
  const submittedLabel = assessment.submittedAt
    ? new Date(assessment.submittedAt).toLocaleDateString('en-AU', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : null;

  return (
    <div className={coachingPage} data-testid="coaching-home-assessment">
      <CoachingPageHeader
        eyebrow="Welcome back"
        title={`Welcome back, ${user.firstName}`}
        description={welcomeMessage}
        testId="coaching-home-assessment-header"
      />
      <CoachingOnboardingStatusBar />
      <section className={coachingCard}>
        <h2 className={coachingCardTitle}>
          {reviewed ? 'Assessment reviewed' : 'Assessment submitted'}
        </h2>
        <p className={`mt-2 ${coachingMuted}`}>
          {reviewed
            ? 'Phill has been through your answers. Your growth plan and monthly actions appear here once Phill approves them.'
            : `Phill is reviewing your answers${submittedLabel ? ` (submitted ${submittedLabel})` : ''}. Your growth plan and monthly actions follow the review, usually before your next session.`}
        </p>
        {reviewed && assessment.customerFeedback ? (
          <div className="mt-4 rounded-lg border border-sky-500/20 bg-sky-500/10 p-4 text-sm text-sky-100">
            {assessment.customerFeedback}
          </div>
        ) : null}
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/dashboard/coaching/onboarding/packet" className={coachingSecondaryBtn}>
            What we sent Phill
          </Link>
          <Link href="/dashboard/coaching/onboarding/assessment" className={coachingSecondaryBtn}>
            View your answers
          </Link>
          <Link href="/dashboard/coaching/sessions" className={coachingPrimaryBtn}>
            Sessions
          </Link>
        </div>
      </section>
    </div>
  );
}

function formatActionDueDate(dueDate: string | Date): string {
  return new Date(dueDate).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
}

function ActiveHome() {
  const { user, welcomeMessage, plan, actions, sessions, marketing } = useCoachingPortal();
  const monthSummary = buildCoachingHomeMonthSummary({
    completedThisMonth: actions.completedThisMonth,
    totalThisMonth: actions.totalThisMonth,
    proposedFixCount: marketing.proposedFixCount,
    marketingHasPack: marketing.hasPack,
    profileReady: marketing.profileReady,
    nextActionTitle: actions.nextAction?.title ?? null,
    nextActionDueLabel: actions.nextAction?.dueDate
      ? formatActionDueDate(actions.nextAction.dueDate)
      : null,
  });

  return (
    <div className={coachingPage} data-testid="coaching-home-active">
      <CoachingPageHeader
        eyebrow="Welcome back"
        title={`Welcome back, ${user.firstName}`}
        description={welcomeMessage}
        testId="coaching-home-header"
      />

      <CoachingOnboardingStatusBar />

      <CoachingCoachChapterCard className="mb-4" />

      <CoachingQuickLinks
        links={coachingHomeQuickLinks({
          marketingReady: marketing.profileReady,
          proposedFixCount: marketing.proposedFixCount,
        })}
        testId="coaching-home-quick-links"
      />

      <CoachingMonthSummaryCard summary={monthSummary} className="mb-2" />

      {marketing.profileReady ? (
        <CoachingFeatureSpotlight
          testId="home-marketing-pack-spotlight"
          eyebrow="Marketing"
          title="Marketing pack"
          icon={Megaphone}
          description={
            marketing.hasPack
              ? `Website review, checklist and 30 days of drafts${
                  marketing.checksPassed != null && marketing.checksTotal
                    ? ` — ${marketing.checksPassed}/${marketing.checksTotal} site checks passing`
                    : ''
                }.${
                  marketing.proposedFixCount > 0
                    ? ` ${marketing.proposedFixCount} fix${marketing.proposedFixCount === 1 ? '' : 'es'} awaiting coach approval.`
                    : ''
                }`
              : 'Automated website and Google link review, ranked fixes, and claim-safe social drafts — coach approves before anything hits your action board.'
          }
          primaryHref={coachingPortalPath('/marketing')}
          primaryLabel={marketing.hasPack ? 'Open marketing pack' : 'Build my pack'}
          secondaryHref={coachingPortalPath('/actions')}
          secondaryLabel={marketing.proposedFixCount > 0 ? 'View proposed fixes' : 'Action board'}
        />
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        {plan.focusTitle ? (
          <section className={coachingCard}>
            <h2 className="text-sm font-semibold text-slate-300">Current focus</h2>
            <p className="mt-2 text-lg font-semibold text-white">{plan.focusTitle}</p>
            {plan.focusDescription ? (
              <p className={`mt-2 ${coachingMuted}`}>{plan.focusDescription}</p>
            ) : null}
            <Link
              href="/dashboard/coaching/plan"
              className={`mt-4 inline-flex ${coachingPrimaryBtn}`}
            >
              View my plan
            </Link>
          </section>
        ) : (
          <section className={coachingCard}>
            <h2 className={coachingCardTitle}>Growth plan</h2>
            <p className={`mt-2 ${coachingMuted}`}>
              No approved growth plan yet. Phill will publish your plan after reviewing your
              assessment.
            </p>
            <Link
              href="/dashboard/coaching/plan"
              className={`mt-4 inline-flex ${coachingSecondaryBtn}`}
            >
              View plan
            </Link>
          </section>
        )}

        {!monthSummary.ctas.some((c) => /next action|proposed fix|action board/i.test(c.label)) ? (
          <section className={coachingCard} data-testid="coaching-home-next-action">
            <h2 className="text-sm font-semibold text-slate-300">Your next action</h2>
            {actions.nextAction ? (
              <>
                <p className="mt-2 text-lg font-semibold text-white">{actions.nextAction.title}</p>
                {actions.nextAction.dueDate ? (
                  <p className={`mt-1 text-xs text-slate-500`}>
                    Due {formatActionDueDate(actions.nextAction.dueDate)}
                  </p>
                ) : null}
                <Link
                  href="/dashboard/coaching/actions"
                  className={`mt-4 inline-flex ${coachingPrimaryBtn}`}
                >
                  View action
                </Link>
              </>
            ) : (
              <>
                <p className={`mt-2 ${coachingMuted}`}>No actions assigned yet.</p>
                <Link
                  href="/dashboard/coaching/actions"
                  className={`mt-4 inline-flex ${coachingSecondaryBtn}`}
                >
                  Action board
                </Link>
              </>
            )}
          </section>
        ) : null}

        <section className={coachingCard}>
          <h2 className="text-sm font-semibold text-slate-300">Upcoming coaching session</h2>
          {sessions.upcoming ? (
            <>
              <p className="mt-2 text-lg font-semibold text-white">
                <SessionTime at={sessions.upcoming.scheduledAt} />
              </p>
              <p className={`mt-1 ${coachingMuted}`}>
                {sessions.upcoming.durationMinutes} min with {sessions.upcoming.coachName}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link href="/dashboard/coaching/sessions" className={coachingPrimaryBtn}>
                  View session
                </Link>
                {sessions.upcoming.meetingUrl ? (
                  <a
                    href={sessions.upcoming.meetingUrl}
                    className={coachingSecondaryBtn}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Join meeting
                  </a>
                ) : null}
              </div>
            </>
          ) : (
            <>
              <p className={`mt-2 ${coachingMuted}`}>You have no upcoming sessions scheduled.</p>
              <Link
                href="/dashboard/coaching/sessions"
                className={`mt-4 inline-flex ${coachingSecondaryBtn}`}
              >
                Book or view sessions
              </Link>
            </>
          )}
        </section>

        <section className={coachingCard}>
          <h2 className="text-sm font-semibold text-slate-300">Latest guidance from Phill</h2>
          {plan.latestGuidance ? (
            <p className={`mt-2 text-sm text-slate-200`}>{plan.latestGuidance}</p>
          ) : (
            <p className={`mt-2 ${coachingMuted}`}>
              Guidance will appear here after your coaching sessions and plan reviews.
            </p>
          )}
        </section>

        <CoachingCheckInCard className="lg:col-span-2" />

        <CoachingAskCoachPanel className="lg:col-span-2" />
      </div>
    </div>
  );
}

export function CoachingPortalHome() {
  const { homeState, access } = useCoachingPortal();

  if (access.mode === 'staff_preview' && homeState === 'locked') {
    return (
      <div className={coachingPage}>
        <p className="mb-4 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
          Staff preview — subscriber data may be empty. Editing requires an active coaching
          subscription.
        </p>
        <ActiveHome />
      </div>
    );
  }

  if (homeState === 'locked') return <LockedHome />;
  return (
    <>
      {access.subscription?.paymentDue ? (
        <div className={coachingPage}>
          <CoachingPaymentDueNotice showLink />
        </div>
      ) : null}
      {homeState === 'onboarding' ? (
        <OnboardingChecklist />
      ) : homeState === 'assessment_pending' ? (
        <AssessmentPendingHome />
      ) : (
        <ActiveHome />
      )}
    </>
  );
}
