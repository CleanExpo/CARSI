import type { Metadata } from 'next';
import { BadgeCheck, Shield } from 'lucide-react';

import Link from 'next/link';
import { HomeTrustStrip } from '@/components/landing/HomeTrustStrip';
import {
  LANDING_DISPLAY_H2_CLASS,
  LANDING_EYEBROW_CLASS,
  LANDING_LEAD_CLASS,
  PUBLIC_PREMIUM_CONTENT_CLASS,
} from '@/components/landing/public-shell-width';
import { PublicConversionJourneyBand } from '@/components/marketing/public-premium/PublicConversionJourneyBand';
import { PublicMarketingHero } from '@/components/marketing/public-premium/PublicMarketingHero';
import { StudentJourneyMap } from '@/components/lms/diagrams/StudentJourneyMap';
import { AboutMissionPillars } from '@/components/marketing/about/AboutMissionPillars';
import { MeetTheBoard } from '@/components/marketing/about/MeetTheBoard';
import { getBoardMembers } from '@/lib/board-members';
import { disciplinePillsFromCodes } from '@/lib/iicrc-discipline-display';
import {
  formatCourseCountForCopy,
  getPublicCatalogueFacts,
  restorationTopicCount,
} from '@/lib/server/public-catalogue-facts';

import { FROM_IICRC_APPROVED_CEC_PROVIDER } from '@/lib/iicrc/approved-wording';
export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const facts = await getPublicCatalogueFacts();
  const n = facts.publishedCourseCount;
  const t = restorationTopicCount(facts);
  const coursePhrase =
    n > 0
      ? `${formatCourseCountForCopy(n)} published course${n === 1 ? '' : 's'}`
      : 'Published courses';
  const discPhrase = `${t} restoration discipline${t === 1 ? '' : 's'}`;
  return {
    // `absolute` skips the root layout's '%s | CARSI' template, which would name the brand twice.
    title: {
      absolute: 'About CARSI | Centre for Australian Restoration and Standards Information',
    },
    description: `CARSI is an Australian online training platform for cleaning and restoration professionals. ${coursePhrase} across ${discPhrase}. 50+ years of combined industry experience.`,
  };
}

const credentials = [
  {
    title: 'CFO & CBFRS credentialed',
    desc: 'Certified Flooring Organisation and Certified Building Flood Recovery Specialist — one of very few holders of both credentials in Australia.',
  },
  {
    title: '50+ years combined experience',
    desc: 'Founders and instructors bring decades of hands-on experience across cleaning, water damage, and building restoration.',
  },
  {
    title: 'Raise the bar',
    desc: 'We exist to lift industry standards through education. Every course is designed by practitioners, for practitioners.',
  },
];

export default async function AboutPage() {
  const facts = await getPublicCatalogueFacts();
  const n = facts.publishedCourseCount;
  const d = facts.disciplineCodes.length;
  // CARSI's own subject names, deduplicated; never the IICRC designation or its code.
  const disciplineRows = [
    ...new Set(
      disciplinePillsFromCodes(
        d > 0 ? facts.disciplineCodes : ['WRT', 'ASD', 'AMRT', 'FSRT', 'OCT', 'CCT']
      ).map((row) => row.label)
    ),
  ];

  const stats = [
    {
      value: n > 0 ? formatCourseCountForCopy(n) : '—',
      label: 'Published courses',
    },
    {
      value: formatCourseCountForCopy(restorationTopicCount(facts)),
      label: 'Restoration disciplines',
    },
    { value: '12+', label: 'Industries served' },
    { value: '24/7', label: 'Study anytime' },
  ];

  return (
    <>
      <PublicMarketingHero
        theme="slate"
        eyebrow="About CARSI"
        title="Raising the bar for restoration professionals"
        lead={`CARSI — the Centre for Australian Restoration and Standards Information — is Australia's online training platform for cleaning and restoration professionals. Beginner, intermediate and advanced courses for people starting out, updating their knowledge, or maintaining continuing education without leaving the job site, ${FROM_IICRC_APPROVED_CEC_PROVIDER}.`}
        actions={
          <>
            <Link
              href="/courses"
              className="inline-flex min-h-12 items-center justify-center rounded-full bg-[#146fc2] px-7 text-sm font-semibold text-white hover:bg-[#0f5fa8]"
            >
              Explore courses
            </Link>
            <Link
              href="/pathways"
              className="inline-flex min-h-12 items-center justify-center rounded-full border border-slate-200 bg-white px-7 text-sm font-semibold text-slate-800"
            >
              Learning pathways
            </Link>
          </>
        }
        aside={
          <div className="rounded-[1.35rem] border border-slate-200/80 bg-gradient-to-br from-[#fafbfc] to-white p-6 shadow-[0_24px_60px_-32px_rgba(15,23,42,0.15)]">
            <p className="text-[11px] font-semibold tracking-[0.2em] text-slate-500 uppercase">
              At a glance
            </p>
            <dl className="mt-4 grid grid-cols-2 gap-4">
              {stats.map((s) => (
                <div key={s.label}>
                  <dt className="font-[family-name:var(--font-display)] text-2xl font-semibold text-slate-950 tabular-nums">
                    {s.value}
                  </dt>
                  <dd className="mt-1 text-[11px] font-medium tracking-wide text-slate-500 uppercase">
                    {s.label}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        }
      />

      <HomeTrustStrip stats={stats} innerClassName={PUBLIC_PREMIUM_CONTENT_CLASS} />

      <section className="border-t border-slate-200/70 bg-white py-16 md:py-24">
        <div className={PUBLIC_PREMIUM_CONTENT_CLASS}>
          <p className={LANDING_EYEBROW_CLASS}>Our mission</p>
          <h2 className={`mt-3 ${LANDING_DISPLAY_H2_CLASS}`}>Growth. Support. Development.</h2>
          <p className={`mt-4 max-w-2xl ${LANDING_LEAD_CLASS}`}>
            Professional development should fit around your work — not the other way around.
          </p>
          <div className="mt-10">
            <AboutMissionPillars />
          </div>
          <div className={`mt-12 max-w-3xl space-y-4 ${LANDING_LEAD_CLASS}`}>
            <p>
              The cleaning and restoration industry is demanding. Technicians work long hours, often
              interstate, responding to water damage, fire, and mould events. For IICRC members,
              continuing education through CECs has historically meant flights, hotels, and days
              away from active jobs. CARSI changes that.
            </p>
            <p>
              Our platform is available 24/7 from any device — whether you&apos;re between jobs in
              regional Queensland or studying at midnight in Perth.
              {n > 0 ? (
                <>
                  {' '}
                  With {formatCourseCountForCopy(n)} course{n === 1 ? '' : 's'} across{' '}
                  {d > 0 ? `${d} disciplines` : 'seven core disciplines'}, plus full-access
                  subscription options, we keep continuing education moving in Australia.
                </>
              ) : null}
            </p>
          </div>
        </div>
      </section>

      <section className="border-t border-slate-200/70 bg-[#fafbfc] py-16 md:py-24">
        <div className={PUBLIC_PREMIUM_CONTENT_CLASS}>
          <p className={LANDING_EYEBROW_CLASS}>Credentials</p>
          <h2 className={`mt-3 ${LANDING_DISPLAY_H2_CLASS}`}>Built on real industry authority</h2>
          <div className="mt-12 grid gap-10 border-t border-slate-200/70 pt-10 md:grid-cols-3">
            {credentials.map((item) => (
              <div
                key={item.title}
                className="md:border-l md:border-slate-200/70 md:pl-8 md:first:border-l-0 md:first:pl-0"
              >
                <h3 className="font-[family-name:var(--font-display)] text-lg font-semibold text-slate-950">
                  {item.title}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-500">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-slate-200/70 bg-white py-16 md:py-24">
        <div className={PUBLIC_PREMIUM_CONTENT_CLASS}>
          <div className="mx-auto max-w-2xl text-center">
            <p className={LANDING_EYEBROW_CLASS}>How it works</p>
            <h2 className={`mt-3 ${LANDING_DISPLAY_H2_CLASS}`}>From enrolment to credential</h2>
          </div>
          <div className="mt-10 rounded-2xl border border-slate-200/80 bg-[#fafbfc] p-6 shadow-sm md:p-10">
            <StudentJourneyMap />
          </div>
        </div>
      </section>

      <section className="border-t border-slate-200/70 bg-[#fafbfc] py-16 md:py-24">
        <div className={PUBLIC_PREMIUM_CONTENT_CLASS}>
          <p className={LANDING_EYEBROW_CLASS}>The CARSI difference</p>
          <h2 className={`mt-3 ${LANDING_DISPLAY_H2_CLASS}`}>Why technicians choose us</h2>
          <div className="mt-12 grid gap-10 md:grid-cols-2">
            <div className="border-t border-slate-200/70 pt-8">
              <BadgeCheck className="mb-4 h-5 w-5 text-[#146fc2]" aria-hidden />
              <p className="text-sm leading-relaxed text-slate-600">
                Traditional restoration training in Australia often requires travel. A two-day
                face-to-face course in a capital city can cost over $2,000 in flights and
                accommodation alone — on top of course fees and lost billing days. CARSI eliminates
                those costs. Courses are self-paced, certificates are instant, and CEC progress is
                tracked in your dashboard.
              </p>
            </div>
            <div className="border-t border-slate-200/70 pt-8">
              <Shield className="mb-4 h-5 w-5 text-[#146fc2]" aria-hidden />
              <p className="text-sm leading-relaxed text-slate-600">
                CARSI is a core pillar of the National Restoration Professionals Group (NRPG)
                onboarding pathway.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-slate-200/70 bg-white py-16 md:py-24">
        <div className={PUBLIC_PREMIUM_CONTENT_CLASS}>
          <p className={LANDING_EYEBROW_CLASS}>Discipline coverage</p>
          <h2 className={`mt-3 ${LANDING_DISPLAY_H2_CLASS}`}>Course catalogue by subject</h2>
          <p className={`mt-4 max-w-2xl ${LANDING_LEAD_CLASS}`}>
            {d > 0
              ? `Published courses across ${disciplineRows.length} restoration discipline${disciplineRows.length === 1 ? '' : 's'} — each awarding a CARSI Southern Hemisphere Restoration Designation.`
              : 'Courses across the core restoration subjects. CEC hours apply only to courses the IICRC has approved.'}
          </p>
          <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {disciplineRows.map((label) => (
              <div
                key={label}
                className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-[#fafbfc] px-4 py-3"
              >
                <span className="text-sm text-slate-600">{label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-slate-200/70 bg-[#fafbfc] py-16 md:py-24">
        <div className={PUBLIC_PREMIUM_CONTENT_CLASS}>
          <p className={LANDING_EYEBROW_CLASS}>Leadership</p>
          <h2 id="board-heading" className={`mt-3 ${LANDING_DISPLAY_H2_CLASS}`}>
            Meet the Board
          </h2>
          <p className={`mt-4 max-w-xl ${LANDING_LEAD_CLASS}`}>
            The people leading CARSI’s direction, course standards and industry partnerships.
          </p>
          <div className="mt-10">
            <MeetTheBoard members={getBoardMembers()} />
          </div>
        </div>
      </section>

      <section className="border-t border-slate-200/70 bg-white py-10">
        <div className={PUBLIC_PREMIUM_CONTENT_CLASS}>
          <p className="max-w-3xl text-xs leading-relaxed text-slate-500">
            The IICRC does not endorse any educational provider, product, offering, or service. The
            Institute expressly disclaims responsibility, endorsement or warranty for third-party
            publications, products, certifications, or instruction. The approved status does not
            award IICRC Certification, only qualified continuing education hours. Where the IICRC
            has approved a course, its CEC hours are shown on the course page.
          </p>
        </div>
      </section>

      <PublicConversionJourneyBand
        headline="Train with practitioners who know the job site"
        subline="Browse the catalogue, follow a pathway, or unlock every published course with yearly membership."
      />
    </>
  );
}
