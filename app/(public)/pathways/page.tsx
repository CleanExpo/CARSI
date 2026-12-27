import { ArrowRight, Compass, Map, Users } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { HomeFaqSection } from '@/components/landing/HomeFaqSection';
import { HomeTrustStrip } from '@/components/landing/HomeTrustStrip';
import { PUBLIC_PREMIUM_CONTENT_CLASS } from '@/components/landing/public-shell-width';
import { PathwayAdvisor } from '@/components/lms/PathwayAdvisor';
import { StudentJourneyMap } from '@/components/lms/diagrams/StudentJourneyMap';
import { PublicConversionJourneyBand } from '@/components/marketing/public-premium/PublicConversionJourneyBand';
import { PublicMarketingHero } from '@/components/marketing/public-premium/PublicMarketingHero';
import { PublicPremiumPathwayCard } from '@/components/marketing/public-premium/PublicPremiumPathwayCard';
import { PublicPremiumSection } from '@/components/marketing/public-premium/PublicPremiumSection';
import { getBackendOrigin } from '@/lib/env/public-url';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'CARSI Learning Pathways — Which Restoration Course Path Is Right for You?',
  description:
    'Explore structured CARSI pathways for water restoration, mould remediation, carpet cleaning and more. Find the right learning path for your career stage and build skills in a practical order.',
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
      'Structured pathways show systematic professional development to employers, clients, and industry bodies. Completing a CARSI pathway shows you have mastered an integrated body of knowledge, not isolated topics. Many insurance panels and government tenders in Australia now require evidence of ongoing professional development. Pathways help you organise your next learning steps. For business owners, enrolling a team in pathways keeps training standards consistent across technicians.',
  },
];

export default async function PathwaysPage() {
  const { items: pathways, total } = await getPathways();

  const stats = [
    { value: total > 0 ? String(total) : 'Advisor', label: 'Pathways' },
    { value: 'Ordered', label: 'Course sequence' },
    { value: 'Teams', label: 'Shared standards' },
    { value: '24/7', label: 'Study anytime' },
  ];

  return (
    <>
      <PublicMarketingHero
        theme="indigo"
        eyebrow="Learning pathways"
        title="A structured path, not a pile of courses"
        lead={`Guided journeys for professional development, team readiness, and practical trade confidence.${
          total > 0
            ? ` ${total} saved pathway${total !== 1 ? 's' : ''} below — or start with the advisor.`
            : ' Start with the advisor below.'
        }`}
        actions={
          <>
            <a
              href="#advisor"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#146fc2] px-7 text-sm font-semibold text-white shadow-[0_14px_40px_-16px_rgba(20,111,194,0.55)] transition hover:bg-[#0f5fa8]"
            >
              Open pathway advisor
              <ArrowRight className="h-4 w-4" aria-hidden />
            </a>
            <Link
              href="/courses"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-7 text-sm font-semibold text-slate-800 hover:border-[#2490ed]/40"
            >
              Browse catalogue
            </Link>
          </>
        }
        aside={
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
            {[
              {
                icon: Map,
                title: 'Logical order',
                body: 'Prerequisites before specialist topics.',
              },
              { icon: Users, title: 'Team alignment', body: 'Same sequence for every technician.' },
              {
                icon: Compass,
                title: 'Career clarity',
                body: 'See the next course before you buy.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-slate-200/80 bg-[#fafbfc] p-5 shadow-sm"
                >
                  <Icon className="h-5 w-5 text-[#146fc2]" aria-hidden />
                  <p className="mt-3 text-sm font-semibold text-slate-950">{item.title}</p>
                  <p className="mt-1 text-sm text-slate-500">{item.body}</p>
                </div>
              );
            })}
          </div>
        }
      />

      <HomeTrustStrip stats={stats} innerClassName={PUBLIC_PREMIUM_CONTENT_CLASS} />

      <PublicPremiumSection
        id="advisor"
        eyebrow="Interactive advisor"
        title="Tell us the job, we name the path"
        lead="Answer a few prompts about your role and goals. We surface disciplines and courses in an order that matches real site work."
        className="border-t border-slate-200/70 bg-gradient-to-b from-[#fafbfc] to-white py-16 md:py-24"
      >
        <div className="mt-10 rounded-[1.35rem] border border-slate-200/80 bg-white p-6 shadow-[0_24px_70px_-40px_rgba(15,23,42,0.2)] md:p-10">
          <PathwayAdvisor />
        </div>
      </PublicPremiumSection>

      <PublicPremiumSection
        eyebrow="Saved pathways"
        title="Pick a journey and follow the sequence"
        lead="Each path links to course pages with enrolment, duration, and CEC details where approved."
        className="border-t border-slate-200/70 bg-white py-16 md:py-24"
      >
        {pathways.length > 0 ? (
          <div className="mt-12 grid grid-cols-1 gap-7 lg:grid-cols-2">
            {pathways.map((p, i) => (
              <PublicPremiumPathwayCard key={p.id} pathway={p} index={i} />
            ))}
          </div>
        ) : (
          <div className="mx-auto mt-12 max-w-xl text-center">
            <Compass className="mx-auto h-9 w-9 text-[#146fc2]" aria-hidden />
            <p className="mt-4 text-[15px] leading-relaxed text-slate-500">
              The advisor above is live now. Saved pathway cards appear here as courses are linked
              to each journey.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link
                href="/courses"
                className="inline-flex min-h-11 items-center rounded-full bg-[#146fc2] px-6 text-sm font-semibold text-white hover:bg-[#0f5fa8]"
              >
                Browse courses
              </Link>
              <Link
                href="/pricing"
                className="inline-flex min-h-11 items-center rounded-full border border-slate-200 bg-white px-6 text-sm font-semibold text-slate-800"
              >
                View pricing
              </Link>
            </div>
          </div>
        )}
      </PublicPremiumSection>

      <section className="border-t border-slate-200/70 bg-[#0f172a] py-16 md:py-24">
        <div className={PUBLIC_PREMIUM_CONTENT_CLASS}>
          <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
            <div>
              <p className="text-[11px] font-medium tracking-[0.22em] text-sky-300/90 uppercase">
                Credential journey
              </p>
              <h2 className="mt-3 font-[family-name:var(--font-display)] text-[2rem] leading-tight font-semibold tracking-[-0.02em] text-white md:text-[2.5rem]">
                From first enrolment to shareable proof
              </h2>
              <p className="mt-4 max-w-md text-[15px] leading-relaxed text-slate-300/90">
                Lessons, checkpoints, certificates, and dashboard progress — the same flow whether
                you buy one course or hold membership.
              </p>
              <Link
                href="/courses"
                className="mt-8 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-sky-200 hover:text-white"
              >
                Explore courses
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-6 md:p-8">
              <StudentJourneyMap />
            </div>
          </div>
        </div>
      </section>

      <HomeFaqSection faqs={faqs} innerClassName={PUBLIC_PREMIUM_CONTENT_CLASS} />
      <PublicConversionJourneyBand />
    </>
  );
}
