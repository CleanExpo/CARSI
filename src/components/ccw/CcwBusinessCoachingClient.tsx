'use client';

import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';

import { BusinessCoachingMonthlySubscribe } from '@/components/ccw/BusinessCoachingMonthlySubscribe';
import {
  BusinessCoachingAddOnsSection,
  BusinessCoachingInclusionsSection,
  BusinessCoachingPortalSection,
} from '@/components/ccw/BusinessCoachingProgramSections';
import { CoachingCheckoutNotice } from '@/components/ccw/CoachingCheckoutNotice';
import { CoachingClosingCta } from '@/components/ccw/CoachingClosingCta';
import { HomeFaqSection } from '@/components/landing/HomeFaqSection';
import { BUTTON_ON_DARK } from '@/components/marketing/buttons';
import { PageHero } from '@/components/marketing/page/PageHero';
import { PhotoSection, ScenePhoto } from '@/components/marketing/page/PagePhoto';
import { PhillPortrait } from '@/components/marketing/about/PhillPortrait';
import {
  PageSection,
  PANEL_BODY,
  PANEL_SOFT,
  PANEL_TITLE,
  SectionHead,
} from '@/components/marketing/page/PageSection';
import { PlatformContextualNext } from '@/components/marketing/platform/PlatformPagePattern';
import { PlatformNav } from '@/components/marketing/PlatformNav';
import { FAQSchema } from '@/components/seo/JsonLd';
import {
  businessCoachingProductName,
  businessCoachingSeatPriceCents,
  formatAudFromCents,
} from '@/lib/marketing/business-coaching';
import {
  carsiCoachingMonthlyPath,
  carsiCoachingMonthlyPriceLabel,
  carsiCoachingMonthlyTagline,
  carsiCoachingProductName,
} from '@/lib/marketing/carsi-coaching-monthly';
import {
  carsiCoachingPortalPath,
  publicCoachingOffer,
} from '@/lib/marketing/carsi-coaching-program';

const planPillars = [
  {
    title: 'What you already have',
    body: 'Past jobs, education, hands-on skill, and the gear on the truck. We start there, not with a generic template.',
  },
  {
    title: 'Where you want to go',
    body: 'The business you want in 6, 12 and 60 months, and what “good” looks like, in plain language.',
  },
  {
    title: 'Built for sale',
    body: 'Every business should be set up so it could be sold. That discipline forces clean systems, real numbers, and marketing that works without you chasing every lead.',
  },
  {
    title: 'Use what you have',
    body: 'More equipment is rarely the answer. We make the most of what is already paid for, like your routes, reviews, website and search visibility, before you spend again.',
  },
] as const;

const monthlySteps = [
  {
    title: 'Tell us about the business',
    body: 'Capture what you have, your market, and your 6 to 12 month targets. Your plan lives in CARSI, not a forgotten Word doc.',
  },
  {
    title: 'Work through weekly actions',
    body: 'Short, ordered steps in your portal: website fixes, Google Business Profile, content, quoting, cash flow, and CARSI training modules that match your gaps.',
  },
  {
    title: 'Put AI to work',
    body: 'Practical AI for small operators: search visibility, content, customer comms, and admin, without replacing your judgement.',
  },
  {
    title: 'Meet with Phill each month',
    body: 'At least one live session with Phill each month: review the month honestly, adjust the plan, and set the next month bespoke to your vision.',
  },
] as const;

const faqs = [
  {
    question: 'Who is this for?',
    answer:
      'Owner-operators in cleaning, pressure washing, restoration, and related trades who have capability on the tools but are not getting marketing traction — weak websites, under-used social, SEO spend without results, or no presence in AI search.',
  },
  {
    question: `How is this different from ${businessCoachingProductName} and the Business Growth Days?`,
    answer: `CARSI runs three separate programs. ${carsiCoachingProductName} (${carsiCoachingMonthlyPriceLabel}) is an ongoing subscription: LMS progress, a customised plan, and a recurring owner session with Phill. ${businessCoachingProductName} is a monthly after-hours group meetup at ${formatAudFromCents(businessCoachingSeatPriceCents)} per seat, booked one session at a time. The Business Growth Days are a one-off two-day in-person event with CCW, priced per sitting and booked through CCW — not a subscription.`,
  },
  {
    question: `What does ${carsiCoachingMonthlyPriceLabel} include?`,
    answer:
      'Strategy (horizontal + direction, living business plan), marketing (website, GBP, social, SEO/AI visibility), operations (quoting and cash flow), curated CARSI modules, AI workflows, the Business Coaching Portal, and at least one live monthly session with Phill. See the full inclusion list on this page.',
  },
  {
    question: 'What is the Business Coaching Portal?',
    answer:
      'A dedicated coaching area (separate from My Learning) for your plan, monthly actions, session prep, and resources. Sign in after subscribing to open it at /dashboard/coaching.',
  },
  // GP-734: the add-ons question is asked only while add-ons can be booked.
  ...(publicCoachingOffer().addOnsBookable
    ? [
        {
          question: `Are add-ons included in ${carsiCoachingMonthlyPriceLabel}?`,
          answer:
            'No. Optional extras (partner seats, extra 1:1s, implementation sprints, etc.) are listed with their prices on this page.',
        },
      ]
    : []),
  {
    question: 'What happens after I subscribe?',
    answer:
      'Your coaching portal opens straight away. You complete a short business profile and assessment, Phill reviews them, and the CARSI team books your first monthly session.',
  },
  {
    question: 'Can I cancel?',
    answer:
      'Yes. Cancel from Billing in your coaching portal at any time. You keep access until the end of the month you have already paid for.',
  },
  {
    question: 'Do I need to be on-site?',
    answer:
      'Most of the work is self-paced online. The monthly session is live (video or in-person when scheduled). You move through the LMS between sessions.',
  },
  {
    question: 'Is this an IICRC CEC course?',
    answer:
      'No. This is business development and marketing systems for owners. Technical training stays in the CARSI course catalogue.',
  },
] as const;

export function CcwBusinessCoachingClient({
  checkoutEnabled,
  children,
}: {
  checkoutEnabled: boolean;
  /** Server-rendered bands shown before the questions: the program comparison and free tools. */
  children?: ReactNode;
}) {
  return (
    <>
      <PageHero
        scene="office-plans"
        inset="whole-job"
        title="Business coaching for cleaning and restoration owners"
        lead={carsiCoachingMonthlyTagline}
        actions={
          <>
            <Suspense fallback={null}>
              <CoachingCheckoutNotice />
            </Suspense>
            <div className="w-full max-w-md rounded-[1.5rem] bg-white p-6">
              <p className="text-base font-semibold text-slate-600">{carsiCoachingProductName}</p>
              <p className="mt-1 font-[family-name:var(--font-display)] text-4xl font-semibold tracking-[-0.025em] text-slate-950">
                {carsiCoachingMonthlyPriceLabel}
              </p>
              <BusinessCoachingMonthlySubscribe
                checkoutEnabled={checkoutEnabled}
                placement="hero"
                className="mt-5"
              />
            </div>
            <div className="flex w-full flex-wrap gap-3">
              <Link href="#coaching-inclusions" className={BUTTON_ON_DARK}>
                What&apos;s included
              </Link>
              <Link href={carsiCoachingPortalPath} className={BUTTON_ON_DARK}>
                Member sign in
              </Link>
            </div>
          </>
        }
      />
      <PlatformNav current={carsiCoachingMonthlyPath} />

      <PageSection
        title="A plan for the business you have"
        lead={
          <p>
            Phill maps what you already bring against where you want the business to go, then builds
            a plan you can carry out in the time you have, without defaulting to &ldquo;buy more
            gear&rdquo;.
          </p>
        }
      >
        <ScenePhoto scene="crew-plan" className="mb-5 aspect-[4/3] md:aspect-[21/8]" sizes="94vw" />
        <div className="grid gap-5 md:grid-cols-2">
          {planPillars.map(({ title, body }) => (
            <article key={title} className={PANEL_SOFT}>
              <h3 className={PANEL_TITLE}>{title}</h3>
              <p className={`mt-3 ${PANEL_BODY}`}>{body}</p>
            </article>
          ))}
        </div>
      </PageSection>

      <PageSection tone="soft">
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-20">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <SectionHead title="How a month runs" size="md" />
            <p className="mt-6 text-base leading-relaxed text-slate-600 md:text-lg">
              Most of the work happens online between sessions: clear steps, visible progress, and
              training matched to your gaps. In the monthly session you look at what worked, what
              didn&apos;t, and what happens next.
            </p>
            <PhillPortrait className="mt-8" />
          </div>
          <ol className="border-t border-slate-300">
            {monthlySteps.map(({ title, body }, index) => (
              <li
                key={title}
                className="grid grid-cols-[3rem_1fr] gap-5 border-b border-slate-300 py-7"
              >
                <span
                  className="font-[family-name:var(--font-display)] text-3xl leading-none font-semibold text-[#0f5fa8]"
                  aria-hidden
                >
                  {index + 1}
                </span>
                <div>
                  <h3 className={PANEL_TITLE}>{title}</h3>
                  <p className={`mt-2 ${PANEL_BODY}`}>{body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </PageSection>

      <BusinessCoachingInclusionsSection />
      <BusinessCoachingAddOnsSection checkoutEnabled={checkoutEnabled} />

      <PhotoSection scene="laptop-desk" side="left">
        <SectionHead title="Half a million in gear, and still invisible online" size="md" />
        <div className="mt-6 text-base leading-relaxed text-slate-600 md:text-lg">
          <p>
            A young owner had put serious money into pressure washing. The website was thin, social
            was set up wrong, and about $800 a month was going to SEO with almost no traction.
            Coaching starts with the skill and gear already there and who the owner wants to be
            known by, then rebuilds marketing and systems before another dollar goes to ads or
            equipment.
          </p>
          <ul className="mt-8 border-t border-slate-300 text-slate-900">
            {[
              'Numbers you can explain to a buyer or a bank',
              'A website, social and SEO that match how you actually work',
              'Monthly accountability with Phill, not a static course',
            ].map((line) => (
              <li key={line} className="border-b border-slate-300 py-4">
                {line}
              </li>
            ))}
          </ul>
        </div>
      </PhotoSection>

      <BusinessCoachingPortalSection />

      {children}

      <FAQSchema questions={[...faqs]} />
      <HomeFaqSection
        faqs={[...faqs]}
        title="Questions owners ask about coaching"
        lead="What you get, what it costs, and how to leave if it isn't for you."
      />
      <PlatformContextualNext current={carsiCoachingMonthlyPath} />
      <CoachingClosingCta checkoutEnabled={checkoutEnabled} />
    </>
  );
}
