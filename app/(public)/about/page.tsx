import { BUTTON_AMBER, BUTTON_ON_DARK, DISPLAY_XL } from '@/components/marketing/buttons';
import { SceneBand } from '@/components/marketing/scene/PageScene';
import type { Metadata } from 'next';
import { ArrowRight } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

import { HomeFinalCtaSection } from '@/components/landing/HomeFinalCtaSection';
import { HomeTrustStrip } from '@/components/landing/HomeTrustStrip';
import {
  LANDING_EYEBROW_CLASS,
  PUBLIC_SHELL_INNER_CLASS,
} from '@/components/landing/public-shell-width';
import { BoardPortraits } from '@/components/marketing/about/BoardPortraits';
import { MeetTheBoard } from '@/components/marketing/about/MeetTheBoard';
import { getBoardMembers } from '@/lib/board-members';
import { disciplinePillsFromCodes } from '@/lib/iicrc-discipline-display';
import { CARSI_ENTITY } from '@/lib/seo/carsi-entity';
import {
  formatCourseCountForCopy,
  getPublicCatalogueFacts,
  restorationTopicCount,
} from '@/lib/server/public-catalogue-facts';

import { IICRC_APPROVED_CEC_PROVIDER } from '@/lib/iicrc/approved-wording';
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
      absolute: `About CARSI | ${CARSI_ENTITY.longName}`,
    },
    description: `CARSI is an Australian online training platform for cleaning and restoration professionals. ${coursePhrase} across ${discPhrase}. 50+ years of combined industry experience.`,
  };
}

const credentials = [
  {
    title: 'CFO & CBFRS credentialed',
    desc: 'Our founder, Phill McGurk, is a Certified Forensic Operator (CFO) and a Certified Bio-Forensic Restoration Specialist (CBFRS).',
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

const pillars = [
  {
    title: 'Growth',
    photo: '/images/courses/moisture-meter-training.webp',
    body: 'Structured pathways from first course to verified competency.',
  },
  {
    title: 'Support',
    photo: '/images/courses/emergency-response.webp',
    body: '24/7 access that fits around on-call schedules and site work.',
  },
  {
    title: 'Development',
    photo: '/images/courses/intro-digital-moisture-mapping.webp',
    body: 'Practitioner-led content aligned with IICRC continuing education.',
  },
];

const journey = ['Enrol', 'Learn', 'Quiz', 'Earn XP', 'Certificate', 'Share'];

const H2 = `mt-4 ${DISPLAY_XL}`;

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
      <section className="about-hero relative overflow-hidden bg-[#071426] text-white">
        <div
          className={`${PUBLIC_SHELL_INNER_CLASS} grid items-center gap-14 py-16 lg:min-h-[min(88svh,58rem)] lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)] lg:gap-16 lg:py-20`}
        >
          <div>
            <p className="text-[11px] font-medium tracking-[0.24em] text-[#8cc8ff] uppercase">
              About CARSI
            </p>
            <h1 className="mt-5 font-[family-name:var(--font-display)] text-[2.9rem] leading-[1] font-semibold tracking-[-0.035em] text-balance md:text-[4.4rem] xl:text-[5.1rem]">
              Raising the bar for restoration professionals
            </h1>
            <p className="mt-7 max-w-xl text-base leading-relaxed text-pretty text-[#c6d5e6]">
              CARSI — the {CARSI_ENTITY.longName} — is Australia&apos;s online training platform for
              cleaning and restoration professionals. Beginner, intermediate and advanced courses
              for people starting out, updating their knowledge, or maintaining continuing education
              without leaving the job site, from an {IICRC_APPROVED_CEC_PROVIDER}.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Link href="/courses" className={BUTTON_AMBER}>
                Browse the catalogue
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <Link href="/contact" className={BUTTON_ON_DARK}>
                Contact CARSI
              </Link>
            </div>
          </div>
          <BoardPortraits members={getBoardMembers()} />
        </div>
      </section>

      <HomeTrustStrip stats={stats} />

      <section className="bg-white py-20 md:py-32">
        <div className={PUBLIC_SHELL_INNER_CLASS}>
          <p className={LANDING_EYEBROW_CLASS}>Our mission</p>
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-20">
            <div>
              <h2 className={`${H2} text-slate-950`}>Growth. Support. Development.</h2>
              <p className="mt-6 max-w-md text-lg leading-relaxed text-slate-600 md:text-xl">
                Professional development should fit around your work — not the other way around.
              </p>
            </div>
            <div className="space-y-5 text-base leading-relaxed text-slate-600 md:text-lg lg:pt-6">
              <p>
                The cleaning and restoration industry is demanding. Technicians work long hours,
                often interstate, responding to water damage, fire, and mould events. For IICRC
                members, continuing education through CECs has historically meant flights, hotels,
                and days away from active jobs. CARSI changes that.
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
          <ul className="mt-16 grid gap-12 md:mt-24 md:grid-cols-3 md:gap-8">
            {pillars.map((pillar) => (
              <li key={pillar.title}>
                <div className="relative mb-7 aspect-[4/3] overflow-hidden rounded-3xl bg-slate-200">
                  <Image
                    src={pillar.photo}
                    alt=""
                    fill
                    sizes="(min-width: 768px) 30vw, 94vw"
                    className="object-cover"
                  />
                </div>
                <h3 className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.015em] text-slate-950 md:text-3xl">
                  {pillar.title}
                </h3>
                <p className="mt-3 text-base leading-relaxed text-slate-600">{pillar.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="bg-[#f4f7fb] py-20 md:py-32">
        <div className={PUBLIC_SHELL_INNER_CLASS}>
          <p className={LANDING_EYEBROW_CLASS}>Leadership</p>
          <h2 id="board-heading" className={`${H2} text-slate-950`}>
            Meet the Board
          </h2>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-slate-600">
            The people leading CARSI’s direction, course standards and industry partnerships.
          </p>
          <div className="mt-12 md:mt-16">
            <MeetTheBoard members={getBoardMembers()} />
          </div>
        </div>
      </section>

      <section className="bg-[#071426] py-20 text-white md:py-32">
        <div className={PUBLIC_SHELL_INNER_CLASS}>
          <p className="text-[11px] font-medium tracking-[0.24em] text-[#8cc8ff] uppercase">
            Credentials
          </p>
          <h2 className={`${H2} max-w-3xl`}>Built on real industry authority</h2>
          <div className="mt-14 grid gap-12 md:mt-20 md:grid-cols-3 md:gap-10">
            {credentials.map((item) => (
              <div key={item.title} className="border-t border-white/25 pt-6">
                <h3 className="font-[family-name:var(--font-display)] text-2xl leading-snug font-semibold">
                  {item.title}
                </h3>
                <p className="mt-4 text-base leading-relaxed text-[#b9cade]">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-white pt-20 md:pt-32">
        <div className={PUBLIC_SHELL_INNER_CLASS}>
          <p className={LANDING_EYEBROW_CLASS}>The CARSI difference</p>
          <h2 className={`${H2} max-w-3xl text-slate-950`}>Why technicians choose us</h2>
          <div className="mt-10 grid gap-8 pb-16 md:mt-14 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] md:gap-16 md:pb-24">
            <p className="text-lg leading-relaxed text-slate-700 md:text-xl">
              Traditional restoration training in Australia often requires travel. A two-day
              face-to-face course in a capital city can cost over $2,000 in flights and
              accommodation alone — on top of course fees and lost billing days. CARSI eliminates
              those costs. Courses are self-paced, certificates are instant, and CEC progress is
              tracked in your dashboard.
            </p>
            <p className="text-base leading-relaxed text-slate-600 md:border-l md:border-slate-200 md:pl-10">
              CARSI is a core pillar of the National Restoration Professionals Group (NRPG)
              onboarding pathway.
            </p>
          </div>
        </div>
        <SceneBand scene="field" />
      </section>

      <section className="bg-white py-20 md:py-32">
        <div className={PUBLIC_SHELL_INNER_CLASS}>
          <p className={LANDING_EYEBROW_CLASS}>How it works</p>
          <h2 className={`${H2} text-slate-950`}>From enrolment to credential</h2>
          <ol className="mt-12 grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 md:mt-16 lg:grid-cols-6">
            {journey.map((step, i) => (
              <li key={step} className="border-t border-slate-300 pt-4">
                <span className="text-sm font-semibold text-[#146fc2] tabular-nums">{i + 1}</span>
                <p className="mt-6 font-[family-name:var(--font-display)] text-xl font-semibold text-slate-950 md:text-2xl">
                  {step}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="bg-[#f4f7fb] py-20 md:py-32">
        <div
          className={`${PUBLIC_SHELL_INNER_CLASS} grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-20`}
        >
          <div>
            <p className={LANDING_EYEBROW_CLASS}>Discipline coverage</p>
            <h2 className={`${H2} text-slate-950`}>Course catalogue by subject</h2>
            <p className="mt-6 max-w-md text-base leading-relaxed text-slate-600">
              {d > 0
                ? `Published courses across ${disciplineRows.length} restoration discipline${disciplineRows.length === 1 ? '' : 's'} — each awarding a CARSI Southern Hemisphere Restoration Designation.`
                : 'Courses across the core restoration subjects. CEC hours apply only to courses the IICRC has approved.'}
            </p>
          </div>
          <ul className="border-t border-slate-300">
            {disciplineRows.map((label) => (
              <li
                key={label}
                className="border-b border-slate-300 font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.015em] text-slate-950 md:text-4xl"
              >
                <Link
                  href="/courses#catalogue"
                  className="group flex items-center justify-between gap-6 py-5 transition-colors hover:text-[#146fc2] focus-visible:ring-2 focus-visible:ring-[#146fc2] focus-visible:outline-none"
                >
                  {label}
                  <ArrowRight
                    className="h-6 w-6 shrink-0 text-slate-400 transition group-hover:translate-x-1 group-hover:text-[#146fc2]"
                    aria-hidden
                  />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="border-t border-slate-200/70 bg-white py-10">
        <div className={PUBLIC_SHELL_INNER_CLASS}>
          <p className="max-w-3xl text-xs leading-relaxed text-slate-500">
            The IICRC does not endorse any educational provider, product, offering, or service. The
            Institute expressly disclaims responsibility, endorsement or warranty for third-party
            publications, products, certifications, or instruction. The approved status does not
            award IICRC Certification, only qualified continuing education hours. Where the IICRC
            has approved a course, its CEC hours are shown on the course page.
          </p>
        </div>
      </section>

      <HomeFinalCtaSection
        title="Train without leaving the job site"
        body="Start with a free course, or talk to us about training for your crew."
        scene="team"
        primary={{ label: 'Browse the catalogue', href: '/courses' }}
        secondary={{ label: 'Contact CARSI', href: '/contact' }}
      />
    </>
  );
}
