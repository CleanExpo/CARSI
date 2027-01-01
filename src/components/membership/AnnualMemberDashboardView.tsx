import { ArrowRight, Award, BookOpen, Calendar, Sparkles } from 'lucide-react';
import Link from 'next/link';

import { DashboardPageReady } from '@/components/dashboard/DashboardPageReady';
import { MemberBillingPortalButton } from '@/components/membership/MemberBillingPortalButton';
import { MemberWelcomeBanner } from '@/components/membership/MemberWelcomeBanner';
import { CecRenewalFigure, CecRenewalStatus } from '@/components/lms/CecRenewalStatus';
import { LearnerLearningJourneyPanel } from '@/components/lms/LearnerLearningJourneyPanel';
import { hasLearnerJourneyContent } from '@/lib/lms/learner-journey-content';
import { australianGreeting } from '@/lib/australian-greeting';
import { isEnrollmentCompleted } from '@/lib/lms/enrollment-completion';
import { MEMBERSHIP_INCLUDES_SHORT } from '@/lib/lms/membership-offer-copy';
import { INDIVIDUAL_MEMBERSHIP, formatMembershipAud } from '@/lib/lms/membership-prices';
import {
  membershipYearProgressPercent,
  resolveAnnualMemberNextAction,
} from '@/lib/membership/annual-member-next-action';
import { YEARLY_MEMBERSHIP_HREF } from '@/lib/membership-marketing';
import type { AnnualMemberDashboardData } from '@/lib/server/annual-member-dashboard';
import type { EnrollmentDto } from '@/lib/server/learner-dashboard-data';
import { renewalProgress } from '@/lib/renewal-progress';
import { GRANTED_MEMBERSHIP_STATUS, PAST_DUE_GRACE_DAYS } from '@/lib/server/entitlements';

const surface = 'learner-home-surface learner-home-card overflow-hidden rounded-[1.25rem]';
const inset = 'learner-home-inset';
const kicker =
  'bg-gradient-to-r from-sky-200 via-cyan-200 to-indigo-200 bg-clip-text text-[11px] font-semibold tracking-[0.2em] text-transparent uppercase';
const heading = 'font-semibold tracking-[-0.02em] text-white';
const muted = 'text-slate-300/80';
const btn =
  'inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-white via-sky-50 to-white px-5 py-2.5 text-[13px] font-semibold text-slate-950 shadow-[0_10px_28px_-10px_rgba(56,189,248,0.8)] transition hover:from-sky-50 hover:to-white';
const btnGhost =
  'inline-flex items-center justify-center gap-2 rounded-full border border-white/15 bg-white/5 px-5 py-2.5 text-[13px] font-semibold text-sky-100 transition hover:border-sky-200/40 hover:bg-white/10';
const linkCta =
  'inline-flex items-center gap-1.5 text-[14px] font-semibold text-sky-200 transition hover:text-white';

const NEXT_ACTION_LABEL = {
  continue: 'Continue',
  enrol: 'View course',
  browse: 'Browse courses',
  credentials: 'View certificates',
} as const;

function formatMemberDate(d: Date | null): string | null {
  if (!d) return null;
  return new Intl.DateTimeFormat('en-AU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Australia/Sydney',
  }).format(d);
}

function displayName(data: AnnualMemberDashboardData): string {
  const name = data.user.fullName?.trim();
  if (name) return name.split(/\s+/)[0] ?? name;
  const email = data.user.email?.split('@')[0];
  return email ? email : 'Member';
}

function learnHref(enr: EnrollmentDto): string {
  if (enr.last_lesson_id) {
    return `/dashboard/learn/${encodeURIComponent(enr.course_slug)}?lesson=${encodeURIComponent(enr.last_lesson_id)}`;
  }
  return `/dashboard/learn/${encodeURIComponent(enr.course_slug)}`;
}

function formatCec(n: number): string {
  return n.toFixed(n % 1 === 0 ? 0 : 1);
}

function BrandRing({
  percent,
  size,
  stroke,
  id,
}: {
  percent: number;
  size: number;
  stroke: number;
  id: string;
}) {
  const pct = Math.min(100, Math.max(0, Math.round(percent)));
  const r = (size - stroke * 2) / 2;
  const circ = 2 * Math.PI * r;
  const mid = size / 2;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden
      >
        <circle
          cx={mid}
          cy={mid}
          r={r}
          fill="none"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth={stroke}
        />
        <circle
          cx={mid}
          cy={mid}
          r={r}
          fill="none"
          stroke={`url(#${id})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={circ - (pct / 100) * circ}
        />
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#7dd3fc" />
            <stop offset="100%" stopColor="#2490ed" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
}

function ProgressTrack({ percent, label }: { percent: number; label: string }) {
  const pct = Math.min(100, Math.max(0, Math.round(percent)));
  return (
    <div
      className="learner-home-bar h-2.5 overflow-hidden rounded-full bg-white/10"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      aria-label={label}
    >
      <i
        className="block h-full rounded-full bg-gradient-to-r from-sky-300 to-[#2490ed] transition-[width] duration-500"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

function membershipStatusLabel(data: AnnualMemberDashboardData): string {
  if (data.membership.reason === 'grace') return 'Payment grace period';
  if (data.membership.status === GRANTED_MEMBERSHIP_STATUS) return 'Active membership';
  if (data.membership.cancelAtPeriodEnd) return 'Cancels at period end';
  if (data.membership.status === 'trialing') return 'Free trial';
  return 'Active yearly membership';
}

export function AnnualMemberDashboardView({
  data,
  welcome = false,
}: {
  data: AnnualMemberDashboardData;
  /** True on the first visit after checkout. */
  welcome?: boolean;
}) {
  const enrollments = data.summary?.enrollments ?? [];
  const enrolledSlugs = new Set(enrollments.map((e) => e.course_slug));
  const nextAction = resolveAnnualMemberNextAction({
    resume: data.resume,
    enrollments,
    recommendations: data.recommendations,
    enrolledSlugs,
  });

  const inProgress = enrollments.filter((e) => !isEnrollmentCompleted(e.status));
  const completed = enrollments.filter((e) => isEnrollmentCompleted(e.status));
  const yearPct = membershipYearProgressPercent({
    memberSince: data.membership.memberSince,
    currentPeriodEnd: data.membership.currentPeriodEnd,
  });
  const renewalDate = formatMemberDate(data.membership.currentPeriodEnd);
  const memberSinceLabel = formatMemberDate(data.membership.memberSince);
  const priceLabel = formatMembershipAud(INDIVIDUAL_MEMBERSHIP);
  const journeyContent = data.learningJourney && hasLearnerJourneyContent(data.learningJourney);
  const granted = data.membership.status === GRANTED_MEMBERSHIP_STATUS;
  const endsRatherThanRenews = granted || data.membership.cancelAtPeriodEnd;
  const cecProgress = renewalProgress(data.renewal, data.summary?.cecHoursFromCompleted ?? 0);

  return (
    <main className="learner-home -mx-4 w-[calc(100%+2rem)] min-w-0 px-4 pb-16 text-slate-900 sm:-mx-6 sm:w-[calc(100%+3rem)] sm:px-6 lg:-mx-10 lg:w-[calc(100%+5rem)] lg:px-10">
      <DashboardPageReady />
      <header className="mt-2 mb-8">
        <p className="text-[11px] font-semibold tracking-[0.2em] text-[#146fc2] uppercase">
          Membership &amp; billing
        </p>
        <h1 className="mt-3 text-[2.5rem] leading-[1.05] font-semibold tracking-tight text-slate-950 sm:text-[2.85rem]">
          {australianGreeting()}, {displayName(data)}
        </h1>
        <p className="mt-3 max-w-2xl text-[15px] leading-6 text-slate-500">
          Your membership, progress and credentials in one place.
        </p>
      </header>

      {welcome && data.membership.reason === 'active' ? <MemberWelcomeBanner /> : null}

      {data.membership.reason === 'grace' ? (
        <p
          className="mb-8 rounded-xl border border-amber-200/80 bg-amber-50 px-5 py-4 text-[14px] text-amber-950"
          role="alert"
        >
          Your latest membership payment is past due. You still have full catalogue access during
          CARSI&apos;s {PAST_DUE_GRACE_DAYS}-day grace period
          {renewalDate ? ` (current period ends ${renewalDate})` : ''}. Update your payment method
          in billing to avoid interruption.
        </p>
      ) : null}

      {data.membership.cancelAtPeriodEnd && data.membership.reason !== 'grace' ? (
        <p className="mb-8 rounded-xl border border-slate-200 bg-white px-5 py-4 text-[14px] text-slate-700">
          Your membership is set to cancel at the end of the current period
          {renewalDate ? ` (${renewalDate})` : ''}. You keep access until then. Renew any time from
          billing if you change your mind.
        </p>
      ) : null}

      {data.enrollmentsFailed ? (
        <p className="mb-8 rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-[14px] text-red-800">
          We could not load your enrolments right now. Refresh the page or open{' '}
          <Link href="/dashboard/student" className="font-semibold underline">
            My learning
          </Link>{' '}
          to continue.
        </p>
      ) : null}

      <section className={`${surface} mb-8 px-7 py-7`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className={kicker}>Next best action</p>
            <h2 className={`mt-3 text-[1.35rem] ${heading}`}>{nextAction.title}</h2>
            {'courseTitle' in nextAction && nextAction.courseTitle ? (
              <p className="mt-1 text-[15px] font-medium text-sky-100">{nextAction.courseTitle}</p>
            ) : null}
            <p className={`mt-2 max-w-xl text-[14px] leading-6 ${muted}`}>{nextAction.subtitle}</p>
          </div>
          <Link href={nextAction.href} className={btn}>
            {NEXT_ACTION_LABEL[nextAction.kind]}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </section>

      <div className="mb-8 grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <section className={`${surface} px-7 py-7`}>
          <div className="flex flex-wrap items-center gap-2">
            <Sparkles className="h-4 w-4 text-sky-300" aria-hidden />
            <p className={kicker}>Membership</p>
          </div>
          <h2 className={`mt-3 text-[1.25rem] ${heading}`}>{membershipStatusLabel(data)}</h2>
          <dl className="mt-6 grid gap-3 sm:grid-cols-2">
            <div className={`${inset} rounded-xl px-4 py-3.5`}>
              <dt className={`text-[11px] ${muted}`}>Plan</dt>
              <dd className={`mt-1.5 text-[15px] ${heading}`}>
                {granted ? 'Set up by CARSI' : `${priceLabel} per year`}
              </dd>
            </div>
            <div className={`${inset} rounded-xl px-4 py-3.5`}>
              <dt className={`text-[11px] ${muted}`}>
                {endsRatherThanRenews ? 'Access until' : 'Renews on'}
              </dt>
              <dd className={`mt-1.5 text-[15px] ${heading}`}>{renewalDate ?? '—'}</dd>
            </div>
            <div className={`${inset} rounded-xl px-4 py-3.5`}>
              <dt className={`text-[11px] ${muted}`}>Member since</dt>
              <dd className={`mt-1.5 text-[15px] ${heading}`}>{memberSinceLabel ?? '—'}</dd>
            </div>
            <div className={`${inset} rounded-xl px-4 py-3.5`}>
              <dt className={`text-[11px] ${muted}`}>Catalogue</dt>
              <dd className={`mt-1.5 text-[15px] ${heading}`}>
                {data.cataloguePublishedCount}{' '}
                {data.cataloguePublishedCount === 1 ? 'published course' : 'published courses'}
              </dd>
            </div>
          </dl>
          <ul className={`mt-6 space-y-2 text-[13px] leading-6 ${muted}`}>
            {MEMBERSHIP_INCLUDES_SHORT.map((line) => (
              <li key={line} className="flex gap-2">
                <span className="text-sky-300" aria-hidden>
                  ·
                </span>
                {line}
              </li>
            ))}
          </ul>
        </section>

        <section className={`${surface} px-7 py-7`}>
          <p className={kicker}>Annual learning journey</p>
          <h2 className={`mt-3 text-[1.25rem] ${heading}`}>Your membership year</h2>
          <p className={`mt-2 text-[13px] ${muted}`}>
            Time elapsed in your current membership period. Use it to pace your professional
            development across the year.
          </p>
          <div className="mt-6">
            <div className="mb-2 flex justify-between text-[12px] text-slate-400">
              <span>Started</span>
              <span className="text-sky-200 tabular-nums">{yearPct}%</span>
              <span>{endsRatherThanRenews ? 'Ends' : 'Renews'}</span>
            </div>
            <ProgressTrack percent={yearPct} label="Membership year progress" />
          </div>
          <dl className="mt-6 grid grid-cols-3 gap-2">
            {(
              [
                [data.summary?.counts.active ?? 0, 'In progress'],
                [data.summary?.counts.completed ?? 0, 'Completed'],
                [data.cataloguePublishedCount, 'Available'],
              ] as const
            ).map(([value, label]) => (
              <div key={label} className={`${inset} rounded-lg px-2 py-3 text-center`}>
                <dd className={`text-xl tabular-nums ${heading}`}>{value}</dd>
                <dt className={`mt-1 text-[10px] tracking-wide uppercase ${muted}`}>{label}</dt>
              </div>
            ))}
          </dl>
        </section>
      </div>

      {journeyContent ? (
        <div className="mb-8">
          <LearnerLearningJourneyPanel variant="dashboard" initialJourney={data.learningJourney} />
        </div>
      ) : null}

      <section className={`${surface} mb-8 px-7 py-7`}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className={kicker}>Learning command centre</p>
            <h2 className={`mt-3 text-[1.35rem] ${heading}`}>Your courses</h2>
            <p className={`mt-2 text-[14px] ${muted}`}>
              {data.summary
                ? `${data.summary.counts.total} enrolments · ${data.summary.counts.active} in progress · ${data.summary.counts.completed} completed`
                : 'Sign in to a course from the catalogue to see progress here.'}
            </p>
          </div>
          <Link href="/dashboard/student" className={btnGhost}>
            Open My learning
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>

        {data.resume ? (
          <div className={`${inset} mt-6 rounded-xl px-5 py-5`}>
            <p className="text-[11px] font-semibold tracking-wide text-sky-300 uppercase">
              Continue learning
            </p>
            <p className={`mt-2 text-[16px] ${heading}`}>{data.resume.course_title}</p>
            <p className={`mt-1 text-[13px] ${muted}`}>
              Lesson {data.resume.lesson_index} of {data.resume.lesson_total}:{' '}
              {data.resume.lesson_title}
            </p>
            <Link href={data.resume.resume_href} className={`mt-4 ${btn}`}>
              Resume lesson
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        ) : inProgress.length === 0 && completed.length === 0 ? (
          <div className={`${inset} mt-6 rounded-xl px-5 py-8 text-center`}>
            <BookOpen className="mx-auto h-8 w-8 text-sky-300/80" aria-hidden />
            <p className={`mt-3 text-[15px] ${heading}`}>No enrolments yet</p>
            <p className={`mt-2 text-[13px] ${muted}`}>
              Pick a course from the catalogue — membership includes every published course.
            </p>
            <Link href="/dashboard/courses" className={`mt-5 ${btn}`}>
              Browse catalogue
            </Link>
          </div>
        ) : (
          <ul className="mt-6 space-y-3">
            {inProgress.slice(0, 4).map((enr) => (
              <li key={enr.id}>
                <Link
                  href={learnHref(enr)}
                  className={`${inset} flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-4 transition hover:bg-white/[0.06]`}
                >
                  <span>
                    <p className={`text-[15px] font-medium text-white`}>{enr.course_title}</p>
                    <p className={`mt-1 text-[12px] ${muted}`}>
                      {Math.round(enr.completion_percentage)}% complete
                    </p>
                  </span>
                  <span className={linkCta}>
                    Continue <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}

        {data.recommendations.length > 0 ? (
          <div className="mt-8 border-t border-white/10 pt-6">
            <h3 className={`text-[1rem] ${heading}`}>Recommended for you</h3>
            <ul className="mt-4 space-y-2">
              {data.recommendations.slice(0, 3).map((c) => (
                <li key={c.slug}>
                  <Link
                    href={`/dashboard/courses/${encodeURIComponent(c.slug)}`}
                    className={`${inset} block rounded-xl px-4 py-3 transition hover:bg-white/[0.06]`}
                  >
                    <p className="text-[14px] font-medium text-white">{c.title}</p>
                    <p className={`mt-0.5 text-[12px] ${muted}`}>{c.reason}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <div className="mb-8 grid gap-6 lg:grid-cols-2">
        <section className={`${surface} px-7 py-7`}>
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-sky-300" aria-hidden />
            <p className={kicker}>Professional achievements</p>
          </div>
          <h2 className={`mt-3 text-[1.25rem] ${heading}`}>Your credentials</h2>
          <div className="mt-5 flex flex-wrap items-center gap-5">
            <BrandRing percent={cecProgress.percent} size={72} stroke={6} id="member-cec-ring" />
            <p className={`text-[2rem] leading-none tabular-nums ${heading}`}>
              <CecRenewalFigure
                progress={cecProgress}
                earnedLabel={formatCec(cecProgress.earned)}
              />
            </p>
          </div>
          <div className="mt-4">
            <ProgressTrack percent={cecProgress.percent} label="CEC renewal progress" />
          </div>
          <CecRenewalStatus progress={cecProgress} textClassName={muted} />
          {!data.renewal ? (
            <p className={`mt-3 text-[13px] ${muted}`}>
              Add your IICRC renewal date on your profile to track CEC inside your renewal period.
            </p>
          ) : null}
          <p className={`mt-4 text-[13px] ${muted}`}>
            {completed.length > 0
              ? `${completed.length} completed course${completed.length === 1 ? '' : 's'} on your record.`
              : 'Finish a course to unlock certificates.'}
            {data.summary?.cecHoursFromCompleted
              ? ` ${data.summary.cecHoursFromCompleted.toFixed(
                  data.summary.cecHoursFromCompleted % 1 === 0 ? 0 : 1
                )} approved CEC hour${
                  data.summary.cecHoursFromCompleted === 1 ? '' : 's'
                } from completed courses.`
              : ''}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href="/dashboard/student/credentials" className={btnGhost}>
              Certificates
            </Link>
            <Link href="/dashboard/student/leaderboard" className={btnGhost}>
              Achievements
            </Link>
          </div>
        </section>

        <section className={`${surface} px-7 py-7`}>
          <p className={kicker}>Course discovery</p>
          <h2 className={`mt-3 text-[1.25rem] ${heading}`}>Included in your membership</h2>
          <p className={`mt-2 text-[14px] leading-6 ${muted}`}>
            Open the catalogue to filter by discipline, IICRC CEC status and duration. Every
            published course is included. Enrol once per course with no extra payment.
          </p>
          <Link href="/dashboard/courses" className={`mt-6 ${btn}`}>
            Open course catalogue
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
          <Link href="/dashboard/pathways" className={`mt-4 block text-[13px] ${linkCta}`}>
            Explore learning pathways
            <ArrowRight className="ml-1 inline h-3.5 w-3.5" aria-hidden />
          </Link>
        </section>
      </div>

      <section className={`${surface} mb-8 px-7 py-7`}>
        <div className="flex flex-wrap items-start gap-3">
          <Calendar className="mt-0.5 h-5 w-5 text-sky-300" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className={kicker}>Membership hub</p>
            <h2 className={`mt-2 text-[1.25rem] ${heading}`}>Billing &amp; subscription</h2>
            <p className={`mt-2 max-w-xl text-[14px] leading-6 ${muted}`}>
              {granted
                ? `CARSI set up this membership for you, so there is no card or renewal to manage.${
                    renewalDate ? ` Your access runs until ${renewalDate}.` : ''
                  }`
                : 'Receipts and payment history live in the Stripe billing portal. From there you can update your card, download invoices or cancel renewal.'}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-4">
              {granted ? null : (
                <MemberBillingPortalButton className="text-[14px] font-semibold text-sky-200 underline underline-offset-4 transition hover:text-white disabled:opacity-60" />
              )}
              <Link
                href={YEARLY_MEMBERSHIP_HREF}
                className={`text-[13px] ${muted} hover:text-sky-200`}
              >
                Membership details &amp; terms
              </Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
