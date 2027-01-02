import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { COURSE_CTA_EVENT } from '@/lib/analytics/carsi-events';

import { HomeFaqSection } from '@/components/landing/HomeFaqSection';
import { HomeFinalCtaSection } from '@/components/landing/HomeFinalCtaSection';
import {
  LANDING_LEAD_CLASS,
  PUBLIC_SHELL_INNER_CLASS,
} from '@/components/landing/public-shell-width';
import { LearningPathwayCard } from '@/components/lms/LearningPathwayCard';
import { JourneyLoopStrip, PathwayAdvisor } from '@/components/lms/PathwayAdvisor';
import { DISPLAY_XL } from '@/components/marketing/buttons';
import { FAQSchema } from '@/components/seo/JsonLd';
import { getBackendOrigin } from '@/lib/env/public-url';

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

      <section className="bg-[#071426] text-white">
        <div className={`${PUBLIC_SHELL_INNER_CLASS} pt-14 pb-16 md:pt-20 md:pb-28`}>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-end lg:gap-20">
            <h1 className="font-[family-name:var(--font-display)] text-[2.75rem] leading-[1] font-semibold tracking-[-0.035em] text-balance md:text-[4.8rem]">
              Find your restoration training pathway
            </h1>
            <div>
              <p className="text-base leading-relaxed text-pretty text-[#c6d5e6] md:text-lg">
                A structured path, not a pile of courses. Pick the situation closest to yours and
                get a first course, then the step after it.
                {total > 0 ? ` ${total} pathway${total !== 1 ? 's' : ''} available.` : ''}
              </p>
              <Link
                href="/pathway"
                data-carsi-event={COURSE_CTA_EVENT}
                data-carsi-context="hub:pathways:planner"
                className="mt-4 inline-flex min-h-11 items-center font-semibold text-[#ffcf70] underline underline-offset-4 hover:text-white"
              >
                Find training for your role and compare costs
              </Link>
            </div>
          </div>
          <div className="mt-12 md:mt-16">
            <PathwayAdvisor />
          </div>
        </div>
      </section>

      {pathways.length > 0 ? (
        <section className="bg-[#f1f5fa] py-20 md:py-28">
          <div className={PUBLIC_SHELL_INNER_CLASS}>
            <h2 className={`text-slate-950 ${DISPLAY_XL}`}>All pathways</h2>
            <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {pathways.map((p) => (
                <LearningPathwayCard key={p.id} pathway={p} />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section className="bg-white py-20 md:py-32">
        <div className={PUBLIC_SHELL_INNER_CLASS}>
          <div className="mb-14 grid gap-6 md:mb-20 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-end lg:gap-20">
            <h2 className={`text-slate-950 ${DISPLAY_XL}`}>From enrolment to credential</h2>
            <p className={`${LANDING_LEAD_CLASS} text-slate-600`}>
              First lesson through to a shareable digital certificate.
            </p>
          </div>
          <JourneyLoopStrip />
        </div>
      </section>

      <section className="bg-[#f1f5fa] py-20 md:py-28">
        <div className={PUBLIC_SHELL_INNER_CLASS}>
          <h2 className={`max-w-[16ch] text-slate-950 ${DISPLAY_XL}`}>Plan it before you pay</h2>
          <ul className="mt-12 border-t border-slate-300">
            {PLANNING_LINKS.map((link) => (
              <li key={link.href} className="border-b border-slate-300">
                <Link
                  href={link.href}
                  className="group grid gap-1 py-6 focus-visible:ring-2 focus-visible:ring-[#146fc2] focus-visible:outline-none md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-center md:gap-10 md:py-8"
                >
                  <span className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.015em] text-slate-950 transition-colors group-hover:text-[#146fc2] md:text-3xl">
                    {link.title}
                  </span>
                  <span className="text-[15px] leading-relaxed text-slate-600">{link.body}</span>
                  <ArrowUpRight
                    className="hidden h-7 w-7 text-slate-500 transition group-hover:text-[#146fc2] md:block"
                    aria-hidden
                  />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <HomeFaqSection faqs={faqs} />
      <HomeFinalCtaSection
        title="Start the first course tonight"
        body="Free courses need only an account, with no card. Move on to the next one when the roster allows."
        scene="pathways"
        primary={{ label: 'Browse free courses', href: '/courses?discipline=free#catalogue' }}
        secondary={{ label: 'See all courses', href: '/courses' }}
      />
    </>
  );
}
