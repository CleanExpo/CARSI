import Link from 'next/link';
import type { Metadata } from 'next';
import { COURSE_CTA_EVENT } from '@/lib/analytics/carsi-events';

import { HomeFaqSection } from '@/components/landing/HomeFaqSection';
import { HomeFinalCtaSection } from '@/components/landing/HomeFinalCtaSection';
import { LearningPathwayCard } from '@/components/lms/LearningPathwayCard';
import { JourneyLoopStrip, PathwayAdvisor } from '@/components/lms/PathwayAdvisor';
import { BUTTON_ON_DARK, BUTTON_WHITE } from '@/components/marketing/buttons';
import { PageHero } from '@/components/marketing/page/PageHero';
import { PhotoCards, PhotoSection } from '@/components/marketing/page/PagePhoto';
import { PageSection, SectionHead } from '@/components/marketing/page/PageSection';
import { FAQSchema } from '@/components/seo/JsonLd';
import { getBackendOrigin } from '@/lib/env/public-url';
import { sceneForHref } from '@/lib/marketing/page-scenes';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Restoration Training Pathways: Find the Right First Course',
  description:
    'Pick your situation and get a first course and a next step. Online training pathways for water damage, mould remediation, carpet cleaning, CEC renewal and teams in Australia.',
  alternates: { canonical: '/pathways' },
};

interface Pathway {
  id: string;
  slug: string;
  title: string;
  description?: string | null;
  iicrc_discipline?: string | null;
  target_certification?: string | null;
  estimated_hours?: string | null;
}

async function getPathways(): Promise<{ items: Pathway[]; total: number }> {
  const backendUrl = getBackendOrigin();
  try {
    const res = await fetch(`${backendUrl}/api/lms/pathways`, {
      next: { revalidate: 120 },
    });
    if (!res.ok) return { items: [], total: 0 };
    return res.json();
  } catch {
    return { items: [], total: 0 };
  }
}

const faqs = [
  {
    question: 'What is a learning pathway?',
    answer:
      'A learning pathway is a structured sequence of courses designed to build expertise in a specific area of restoration or cleaning. CARSI pathways guide you through prerequisite knowledge, core competencies, and advanced techniques in a logical order. CEC approval is course-specific. Check individual course pages for current approval details before planning certification renewal. IICRC certification itself is obtained through schools and examinations approved by the IICRC. Each pathway is a CARSI journey with CARSI-issued designations, not IICRC certifications.',
  },
  {
    question: 'Which CARSI pathway is right for me?',
    answer:
      'Your ideal pathway depends on your current experience and career objectives. New technicians usually start with water restoration fundamentals. Experienced professionals looking to expand their offering should consider a multi-discipline path. If you already hold IICRC certifications, check the approval details for each course before including it in your renewal plan. Specialist contractors in carpet care, commercial cleaning, or facility maintenance will find dedicated journeys for those sectors.',
  },
  {
    question: 'How do pathways help with career progression?',
    answer:
      'Structured pathways show systematic professional development to employers, clients, and industry bodies. Check any evidence requirements with the organisation requesting your training record. Pathways help you organise your next learning steps. For business owners, enrolling a team in pathways keeps training standards consistent across technicians.',
  },
];

const PLANNING_LINKS = [
  {
    title: 'Training guides by role',
    body: 'For builders, insurers, facility teams, healthcare, strata and cleaning contractors.',
    href: '/role-guides',
  },
  {
    title: 'What restoration training costs',
    body: 'One published fee from another provider, checked at source, beside what a CARSI course costs.',
    href: '/restoration-training-cost-australia',
  },
  {
    title: 'Courses with CEC hours',
    body: 'The courses that hold a current approval, with hours and expiry dates.',
    href: '/iicrc-cec-courses',
  },
];

export default async function PathwaysPage() {
  const { items: pathways, total } = await getPathways();

  return (
    <>
      <FAQSchema questions={faqs} />

      <PageHero
        scene="contents"
        inset="moisture-map"
        title="Find your restoration training pathway"
        lead={`A structured path, not a pile of courses. Pick the situation closest to yours and get a first course, then the step after it.${
          total > 0 ? ` ${total} pathway${total !== 1 ? 's' : ''} available.` : ''
        }`}
        actions={
          <>
            <Link href="#advisor" className={BUTTON_WHITE}>
              Find my first course
            </Link>
            <Link
              href="/pathway"
              data-carsi-event={COURSE_CTA_EVENT}
              data-carsi-context="hub:pathways:planner"
              className={BUTTON_ON_DARK}
            >
              Compare costs for your role
            </Link>
          </>
        }
      />

      <PageSection
        id="advisor"
        tone="soft"
        title="Which one sounds like you?"
        lead="Choose one and the plan under it changes: where to start, what comes next and who it suits."
      >
        <PathwayAdvisor />
      </PageSection>

      {pathways.length > 0 ? (
        <PageSection title="All pathways">
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {pathways.map((p) => (
              <LearningPathwayCard key={p.id} pathway={p} />
            ))}
          </div>
        </PageSection>
      ) : null}

      <PhotoSection scene="whole-job" side="left">
        <SectionHead title="From enrolment to credential" size="md" />
        <p className="mt-5 mb-8 text-base leading-relaxed text-slate-600 md:text-lg">
          First lesson through to a shareable digital certificate.
        </p>
        <JourneyLoopStrip />
      </PhotoSection>

      <PageSection tone="blue" title="Plan it before you pay">
        <PhotoCards
          items={PLANNING_LINKS.map((link) => ({ ...link, photo: sceneForHref(link.href) }))}
        />
      </PageSection>

      <HomeFaqSection faqs={faqs} />
      <HomeFinalCtaSection
        scene="carpet-office"
        title="Start the first course tonight"
        body="Free courses need only an account, with no card. Move on to the next one when the roster allows."
        primary={{ label: 'Browse free courses', href: '/courses?discipline=free#catalogue' }}
        secondary={{ label: 'See all courses', href: '/courses' }}
      />
    </>
  );
}
