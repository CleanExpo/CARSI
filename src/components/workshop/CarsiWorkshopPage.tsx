import { HomeFaqSection } from '@/components/landing/HomeFaqSection';
import { HomeFinalCtaSection } from '@/components/landing/HomeFinalCtaSection';
import {
  BUTTON_BLUE,
  BUTTON_ON_DARK,
  BUTTON_OUTLINE,
  BUTTON_WHITE,
} from '@/components/marketing/buttons';
import { PageHero } from '@/components/marketing/page/PageHero';
import { ScenePhoto } from '@/components/marketing/page/PagePhoto';
import { PhillPortrait } from '@/components/marketing/about/PhillPortrait';
import {
  PageSection,
  PANEL_BODY,
  PANEL_TITLE,
  PANEL_WHITE,
  SectionHead,
} from '@/components/marketing/page/PageSection';
import { PlatformContextualNext } from '@/components/marketing/platform/PlatformPagePattern';
import { PlatformNav } from '@/components/marketing/PlatformNav';
import { carsiCoachingMonthlyPath } from '@/lib/marketing/carsi-coaching-monthly';
import {
  CARSI_WORKSHOP_COURSE_SLUG,
  CARSI_WORKSHOP_PATH,
  type WorkshopAccessState,
} from '@/lib/server/carsi-workshop-access';
import { Download, Lock } from 'lucide-react';
import Link from 'next/link';

import { FROM_IICRC_APPROVED_CEC_PROVIDER } from '@/lib/iicrc/approved-wording';
/** Pillar topics — hero. */
const PILLAR_LINE = 'Fibre, chemistry, methods, upholstery, hard floors, business and maintenance.';

/** Subordinate partner credit. CARSI owns and delivers the course. */
export const WORKSHOP_PARTNER_CREDIT =
  'Delivered on the CARSI roadshow with partner venue Carpet Cleaners Warehouse (CCW).';

const agendaDay1 = [
  'Welcome, safety and tier self-assessment',
  'Fibre science, with live burn tests',
  'Chemistry: pH, surfactants and CHAT',
  'Five principles, hands-on at four stations',
  'Machinery and preventive maintenance',
  'Spot and stain decision tree',
  'Close and networking',
] as const;

const agendaDay2 = [
  'Upholstery fibres and the four-test pre-inspection',
  'Six upholstery methods, hands-on',
  'Hard floor inspection basics',
  'Business: costing, pricing and contracts',
  'Expert board case review and take-home manual',
] as const;

const included = [
  {
    title: 'CARSI original curriculum',
    body: '16 online modules that follow the two days, with a knowledge check at the end of each one.',
  },
  {
    title: 'Two days on the tools',
    body: 'Hands-on modules across carpet, stain removal, upholstery, hard floors, business and machinery.',
  },
  {
    title: 'Certificate of attendance',
    body: 'Issued by CARSI once you are checked in on both days. No IICRC CECs are attached to this workshop.',
  },
] as const;

const trainerMeta = [
  { term: 'Standards', text: 'ANSI/IICRC S100, S300 and S220, applied in the Australian context' },
  { term: 'CARSI', text: `Online courses ${FROM_IICRC_APPROVED_CEC_PROVIDER}` },
  { term: 'Focus', text: 'Carpet, stain removal, upholstery, hard floors, business and machinery' },
  { term: 'Method', text: 'Three tiers (newby, intermediate and pro) built into every module' },
] as const;

const faq = [
  {
    question: 'Who can open the online course?',
    answer:
      'CARSI roadshow attendees who checked in, and authorised CARSI instructors. Your CARSI account is created when you check in on Day 1. Sign in with the email you checked in with.',
  },
  {
    question: 'I checked in but cannot sign in. What now?',
    answer:
      'Use "Forgot password" on the sign-in page with the email you gave at check-in. If that email does not work, contact CARSI and we will match your check-in record.',
  },
  {
    question: 'What certificate do I receive?',
    answer:
      'A CARSI certificate of attendance once you are checked in on both days. No IICRC CECs are attached to this workshop.',
  },
  {
    question: 'Is the course listed in the CARSI catalogue?',
    answer: 'No. It is a cohort course for roadshow attendees and is not sold or listed publicly.',
  },
] as const;

const PARTICIPANT_MANUAL_HREF = '/api/lms/workshops/carpet-cleaning/participant-manual';
const INSTRUCTOR_MANUAL_HREF = '/api/lms/workshops/carpet-cleaning/instructor-manual';
const COURSE_HREF = `/dashboard/learn/${CARSI_WORKSHOP_COURSE_SLUG}`;

function AccessPanel({ access }: { access: WorkshopAccessState }) {
  if (access === 'signed-out') {
    return (
      <div className="rounded-[2rem] bg-white p-8 md:p-12">
        <div className="mb-7">
          <div>
            <h3 className={PANEL_TITLE}>Sign in to open the course</h3>
            <p className="mt-3 text-base leading-relaxed text-slate-600">
              The online course and participant manual are for checked-in roadshow attendees and
              authorised CARSI instructors. Sign in with the email you used at check-in.
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link
            href={`/login?next=${encodeURIComponent(CARSI_WORKSHOP_PATH)}`}
            className={BUTTON_BLUE}
          >
            Sign in
          </Link>
          <Link href="/forgot-password" className={BUTTON_OUTLINE}>
            Set or reset my password
          </Link>
        </div>
      </div>
    );
  }

  if (access === 'not-enrolled') {
    return (
      <div className="rounded-[2rem] border border-amber-300 bg-amber-50 p-8 md:p-12">
        <h3 className={PANEL_TITLE}>This account is not on a workshop cohort</h3>
        <p className="mt-3 text-base leading-relaxed text-slate-700">
          The course opens for the CARSI account created at your roadshow check-in. If you attended
          and signed in with a different email, contact CARSI and we will match your check-in
          record.
        </p>
        <div className="mt-5">
          <Link href="/contact" className={BUTTON_OUTLINE}>
            Contact CARSI
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-[2rem] bg-white p-8 md:p-12">
      <div className="mb-7">
        <div>
          <h3 className={PANEL_TITLE}>You&apos;re in</h3>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            {access === 'staff'
              ? 'You are signed in as an authorised CARSI instructor.'
              : 'Your workshop enrolment is active.'}
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <Link href={COURSE_HREF} className={BUTTON_BLUE}>
          Open the course
        </Link>
        {/* The manuals are HTML documents served by an API route, so they open in a
            new tab instead of client-side navigation (next/link would fetch them as a page). */}
        <a
          href={PARTICIPANT_MANUAL_HREF}
          target="_blank"
          rel="noopener noreferrer"
          className={BUTTON_OUTLINE}
        >
          <Download className="h-4 w-4" aria-hidden /> Participant manual
        </a>
        {access === 'staff' ? (
          <a
            href={INSTRUCTOR_MANUAL_HREF}
            target="_blank"
            rel="noopener noreferrer"
            className={BUTTON_OUTLINE}
          >
            <Lock className="h-4 w-4" aria-hidden /> Instructor manual
          </a>
        ) : null}
      </div>
    </div>
  );
}

export function CarsiWorkshopPage({ access }: { access: WorkshopAccessState }) {
  return (
    <>
      <PageHero
        scene="rug-wash"
        inset="upholstery"
        title="CARSI Carpet Cleaning Workshop"
        lead={
          <>
            <p>
              Two hands-on days with CARSI, then a 16-module online course and participant manual
              for everyone who attended.
            </p>
            <p>{PILLAR_LINE}</p>
          </>
        }
        actions={
          <>
            <a href="#materials" className={BUTTON_WHITE}>
              Attendee access
            </a>
            <Link href="/events/ccw-roadshow" className={BUTTON_ON_DARK}>
              See roadshow dates
            </Link>
          </>
        }
        stats={[
          { value: '2 days', label: 'Hands-on' },
          { value: '16', label: 'Online modules' },
          { value: '3 tiers', label: 'Newby, intermediate and pro' },
          { value: 'Free', label: 'Course access for attendees' },
        ]}
      />
      <PlatformNav current={CARSI_WORKSHOP_PATH} />

      <PageSection headingId="workshop-agenda-heading" title="Two days on the tools">
        <div className="grid gap-5 lg:grid-cols-2">
          {[
            {
              day: 'Day 1',
              topic: 'Carpet and stain fundamentals',
              lines: agendaDay1,
              scene: 'carpet-office' as const,
            },
            {
              day: 'Day 2',
              topic: 'Upholstery, hard floors, business and maintenance',
              lines: agendaDay2,
              scene: 'stone-floor' as const,
            },
          ].map(({ day, topic, lines, scene }) => (
            <article key={day} className="overflow-hidden rounded-[2rem] bg-[#f1f5fa]">
              <ScenePhoto scene={scene} className="aspect-[16/10] rounded-none" />
              <div className="p-7 md:p-12">
                <h3 className="font-[family-name:var(--font-display)] text-4xl font-semibold tracking-[-0.025em] text-slate-950 md:text-5xl">
                  {day}
                </h3>
                <p className="mt-2 text-base text-slate-600">{topic}</p>
                <ul className="mt-8 border-t border-slate-300">
                  {lines.map((line) => (
                    <li
                      key={line}
                      className="border-b border-slate-300 py-4 text-base text-slate-800"
                    >
                      {line}
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          ))}
        </div>
      </PageSection>

      <PageSection
        tone="soft"
        headingId="workshop-included-heading"
        title="What's included"
        lead={WORKSHOP_PARTNER_CREDIT}
      >
        <div className="grid gap-5 md:grid-cols-3">
          {included.map(({ title, body }) => (
            <article key={title} className={PANEL_WHITE}>
              <h3 className={PANEL_TITLE}>{title}</h3>
              <p className={`mt-3 ${PANEL_BODY}`}>{body}</p>
            </article>
          ))}
        </div>
      </PageSection>

      <PageSection headingId="workshop-trainer-heading">
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-20">
          <div>
            <SectionHead
              id="workshop-trainer-heading"
              title="Your trainer is Phill McGurk"
              size="md"
            />
            <p className="mt-6 text-base leading-relaxed text-slate-600 md:text-lg">
              A CARSI original curriculum, written for Australian technicians and referenced to the
              ANSI/IICRC carpet, upholstery and hard-floor standards.
            </p>
            <PhillPortrait className="mt-8" />
          </div>
          <dl className="border-t border-slate-300">
            {trainerMeta.map(({ term, text }) => (
              <div
                key={term}
                className="grid gap-1 border-b border-slate-300 py-5 sm:grid-cols-[8rem_1fr] sm:gap-6"
              >
                <dt className="text-base font-semibold text-slate-950">{term}</dt>
                <dd className="text-base leading-relaxed text-slate-600">{text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </PageSection>

      <PageSection id="materials" headingId="workshop-access-heading" tone="blue">
        <div className="grid gap-10 lg:grid-cols-2 lg:items-center lg:gap-20">
          <div>
            <SectionHead id="workshop-access-heading" title="Course and manual" />
            <p className="mt-6 max-w-md text-base leading-relaxed text-slate-700 md:text-lg">
              Free for checked-in roadshow attendees and authorised CARSI instructors.
            </p>
          </div>
          <AccessPanel access={access} />
        </div>
      </PageSection>

      <HomeFaqSection
        faqs={faq.map((f) => ({ ...f }))}
        title="Questions from attendees"
        lead="Getting into the course, your certificate, and what the workshop does not include."
      />
      <PlatformContextualNext current={CARSI_WORKSHOP_PATH} />
      <HomeFinalCtaSection
        scene="office-plans"
        title="Want help with the business side?"
        body="Monthly coaching with Phill covers pricing, marketing and the numbers behind the jobs."
        primary={{ label: 'See Business Coaching', href: carsiCoachingMonthlyPath }}
        secondary={{ label: 'Browse the catalogue', href: '/courses' }}
      />
    </>
  );
}
