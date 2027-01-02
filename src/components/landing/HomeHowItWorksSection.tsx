'use client';

import {
  animate,
  motion,
  useInView,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from 'framer-motion';
import { ArrowRight, BadgeCheck, Check, Play, Search, ShieldCheck } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef } from 'react';

import { LANDING_EASE } from '@/components/landing/landing-motion';
import {
  LANDING_LEAD_CLASS,
  PUBLIC_SHELL_INNER_CLASS,
} from '@/components/landing/public-shell-width';
import { DISPLAY_XL } from '@/components/marketing/buttons';

/** Animated hours read-out for the CEC ledger vignette. Counts up in view. */
function CecHoursCounter({ to }: { to: number }) {
  const reduceMotion = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  // The server sends the final figure, so the first client render matches it with motion on or off.
  const value = useMotionValue(to);
  const display = useTransform(value, (v: number) => v.toFixed(1));

  useEffect(() => {
    if (!inView || reduceMotion) return;
    value.set(0);
    const controls = animate(value, to, {
      duration: 1.4,
      ease: LANDING_EASE,
      delay: 0.45,
    });
    return () => controls.stop();
  }, [inView, reduceMotion, to, value]);

  return (
    <span ref={ref} className="tabular-nums">
      <motion.span>{display}</motion.span>
    </span>
  );
}

const MOCKUP =
  'w-[21rem] max-w-full rounded-3xl bg-white p-6 shadow-[0_30px_60px_-30px_rgba(7,20,38,0.7)]';

/** Step 1: a course search with its filters. */
function SearchVignette() {
  return (
    <div className={MOCKUP}>
      <div className="flex items-center gap-3 rounded-2xl bg-slate-100 px-4 py-3.5">
        <Search className="h-4 w-4 shrink-0 text-slate-500" />
        <span className="text-base text-slate-900">mould remediation</span>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {['Topic', 'Level', 'Duration'].map((chip) => (
          <span
            key={chip}
            className="rounded-full border border-slate-300 px-3.5 py-1.5 text-sm text-slate-700"
          >
            {chip}
          </span>
        ))}
        <span className="rounded-full bg-[#ffb224] px-3.5 py-1.5 text-sm font-semibold text-[#071426]">
          Free
        </span>
      </div>
    </div>
  );
}

/** Step 2: a lesson part way through. */
function PlayerVignette() {
  return (
    <div className={MOCKUP}>
      <p className="text-sm text-slate-600">Lesson 4 of 7</p>
      <p className="mt-1 font-[family-name:var(--font-display)] text-xl font-semibold text-slate-950">
        Structural drying essentials
      </p>
      <div className="mt-5 h-2 overflow-hidden rounded-full bg-slate-200">
        <div className="h-full w-[57%] rounded-full bg-[#146fc2]" />
      </div>
      <div className="mt-5 flex items-center gap-3 rounded-2xl bg-[#146fc2] px-4 py-3.5 text-white">
        <Play className="h-4 w-4 fill-white" />
        <span className="text-base font-semibold">Resume lesson</span>
      </div>
    </div>
  );
}

/**
 * Illustrative ledger rows for the station 03 mock-up. Not learner data.
 *
 * GP-537: the counter used to read a hard-coded 14.0 over rows that add to 6.0. 14 is the IICRC
 * renewal figure in RENEWAL_CEC_REQUIRED, so the mock-up looked like a completed renewal, and it
 * did not add up. The total is now the sum of these rows, and the vignette shows no target: the
 * real per-learner target lives in the learner dashboard (src/lib/renewal-progress.ts).
 */
const LEDGER_ROWS = [
  { label: 'Logged 14 Jul', hours: 4 },
  { label: 'Logged 2 Jun', hours: 2 },
] as const;
const LEDGER_TOTAL = LEDGER_ROWS.reduce((sum, row) => sum + row.hours, 0);

/** Station 03: a small CEC ledger with the hours counter ticking up. */
function LedgerVignette() {
  return (
    <div className="w-[21rem] max-w-full rounded-3xl bg-white p-6 shadow-[0_30px_60px_-30px_rgba(7,20,38,0.7)]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-slate-700">CEC record</span>
        <span className="rounded-full bg-[#eaf3fc] px-3 py-1 text-xs font-semibold text-[#146fc2]">
          Up to date
        </span>
      </div>
      <p className="mt-4 flex items-baseline gap-1.5">
        <span className="font-[family-name:var(--font-display)] text-[3.4rem] leading-none font-semibold tracking-[-0.02em] text-slate-950">
          <CecHoursCounter to={LEDGER_TOTAL} />
        </span>
        <span className="text-sm text-slate-600">hours logged</span>
      </p>
      <div className="mt-5 space-y-3 border-t border-slate-200 pt-4">
        {LEDGER_ROWS.map((row) => (
          <div key={row.label} className="flex items-center gap-3 text-sm">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <Check className="h-3 w-3" />
            </span>
            <span className="shrink-0 text-slate-600">{row.label}</span>
            <span className="h-px min-w-4 flex-1 bg-gradient-to-r from-slate-200 to-transparent" />
            <span className="shrink-0 font-semibold text-slate-700 tabular-nums">
              {row.hours.toFixed(1)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Step 4: a credential as someone checking it sees it. */
function CredentialVignette() {
  return (
    <div className={MOCKUP}>
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#146fc2] text-white">
        <ShieldCheck className="h-6 w-6" />
      </span>
      <p className="mt-5 text-sm text-slate-600">CARSI designation</p>
      <p className="mt-1 font-[family-name:var(--font-display)] text-xl font-semibold text-slate-950">
        Water Restoration Practitioner
      </p>
      <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3.5 py-1.5 text-sm font-semibold text-emerald-800">
        <BadgeCheck className="h-4 w-4" />
        Verified
      </p>
    </div>
  );
}

const STEPS = [
  {
    title: 'Browse by need',
    text: 'Search by discipline, level, CEC hours, free courses, or course outcome.',
    photo: '/images/courses/moisture-meter-training.webp',
    Vignette: SearchVignette,
  },
  {
    title: 'Learn around jobs',
    text: 'Resume lessons whenever the roster allows, on desktop or mobile.',
    photo: '/images/courses/emergency-response.webp',
    Vignette: PlayerVignette,
  },
  {
    title: 'Track CECs',
    text: 'Keep progress and continuing education details visible in your dashboard.',
    photo: '/images/courses/intro-applied-structural-drying.webp',
    Vignette: LedgerVignette,
  },
  {
    title: 'Share credentials',
    text: 'Use certificates and verification pages for employers, clients, or renewal.',
    photo: '/images/courses/intro-water-damage-restoration.webp',
    Vignette: CredentialVignette,
  },
] as const;

/**
 * Four steps as full-width cards that pin and stack as the page scrolls (see .stack-card in
 * globals.css). On phones, short windows and older browsers they are simply a list.
 */
export function HomeHowItWorksSection() {
  return (
    <section aria-labelledby="home-how-it-works-heading" className="bg-white py-20 md:py-32">
      <div className={PUBLIC_SHELL_INNER_CLASS}>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-end lg:gap-20">
          <h2 id="home-how-it-works-heading" className={`text-slate-950 ${DISPLAY_XL}`}>
            Four steps from sign up to proof
          </h2>
          <div>
            <p className={`${LANDING_LEAD_CLASS} text-slate-600`}>
              No classrooms, no waiting lists. Pick a course tonight, study when the roster allows,
              and walk away with credentials your clients can check.
            </p>
            <Link
              href="/pathways"
              className="mt-4 inline-flex min-h-11 items-center gap-2 font-semibold text-[#146fc2] underline-offset-4 hover:underline"
            >
              Browse structured pathways
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </div>

        <ol className="mt-14 space-y-6 md:mt-20">
          {STEPS.map(({ title, text, photo, Vignette }, i) => (
            <li
              key={title}
              className="stack-card overflow-hidden rounded-[2rem] bg-[#071426] text-white md:rounded-[2.5rem] lg:grid lg:min-h-[30rem] lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]"
              style={{ '--i': i } as React.CSSProperties}
            >
              <div className="flex flex-col justify-between gap-10 p-8 md:p-12">
                <span
                  className="font-[family-name:var(--font-display)] text-6xl font-semibold text-[#ffb224] tabular-nums md:text-7xl"
                  aria-hidden
                >
                  {i + 1}
                </span>
                <div>
                  <h3 className="font-[family-name:var(--font-display)] text-3xl leading-tight font-semibold tracking-[-0.02em] md:text-5xl">
                    <span className="sr-only">Step {i + 1}. </span>
                    {title}
                  </h3>
                  <p className="mt-4 max-w-md text-base leading-relaxed text-[#c6d5e6] md:text-lg">
                    {text}
                  </p>
                </div>
              </div>
              <div
                className="relative flex min-h-[25rem] items-center justify-center p-6"
                aria-hidden
              >
                <Image
                  src={photo}
                  alt=""
                  fill
                  sizes="(min-width: 1024px) 52vw, 94vw"
                  className="object-cover"
                />
                <div className="absolute inset-0 bg-[#071426]/35" />
                <div className="relative">
                  <Vignette />
                </div>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
