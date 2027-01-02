'use client';

import { ArrowRight, Check } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import Image from 'next/image';
import Link from 'next/link';

import {
  LANDING_VIEWPORT,
  REVEAL_VISIBLE,
  revealInitial,
  revealTransition,
} from '@/components/landing/landing-motion';
import { PUBLIC_SHELL_INNER_CLASS } from '@/components/landing/public-shell-width';
import { BUTTON_BLUE, DISPLAY_XL } from '@/components/marketing/buttons';

const ROWS: readonly { topic: string; classroom: string; carsi: string }[] = [
  {
    topic: 'Where',
    classroom: 'At a training venue you travel to',
    carsi: 'On your phone, tablet or computer',
  },
  {
    topic: 'When',
    classroom: 'On the dates the class runs',
    carsi: 'Any hour that suits the roster',
  },
  {
    topic: 'Time off the tools',
    classroom: 'The length of the class, plus travel',
    carsi: 'Stop mid-lesson for a job, pick it up later',
  },
  {
    topic: 'What it covers',
    classroom: 'What is on the timetable',
    carsi: 'The next course you need, from first job to advanced practice',
  },
];

/**
 * Sits directly under the hero. One argument (you can train without leaving work), shown as a
 * side-by-side comparison, then the catalogue in figures.
 */
export function HomeWhySection({ stats }: { stats: { value: string; label: string }[] }) {
  const reduceMotion = useReducedMotion();
  const reveal = (i: number) => ({
    initial: revealInitial(reduceMotion, 'md'),
    whileInView: REVEAL_VISIBLE,
    viewport: LANDING_VIEWPORT,
    transition: revealTransition(i),
  });

  return (
    <section aria-labelledby="home-why-heading" className="bg-white py-20 md:py-28">
      <div className={PUBLIC_SHELL_INNER_CLASS}>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-end lg:gap-20">
          <h2 id="home-why-heading" className={`text-slate-950 ${DISPLAY_XL}`}>
            Keep working while you keep learning
          </h2>
          <p className="text-base leading-relaxed text-pretty text-slate-600 md:text-lg">
            Most training asks a technician to leave the tools, travel to a classroom, and give up a
            day of income. CARSI was built so you don&rsquo;t have to.
          </p>
        </div>

        <div className="mt-12 grid gap-8 md:mt-16 lg:grid-cols-[minmax(0,0.72fr)_minmax(0,1.28fr)] lg:gap-10">
          <motion.figure
            {...reveal(0)}
            className="relative min-h-[22rem] overflow-hidden rounded-3xl bg-slate-200"
          >
            <Image
              src="/images/courses/concrete-moisture-testing.webp"
              alt="Technician kneeling to take a moisture reading from a concrete floor"
              fill
              sizes="(min-width: 1024px) 34vw, 94vw"
              className="object-cover"
            />
            <div
              className="absolute inset-x-0 bottom-0 h-3/5 bg-linear-to-t from-[#071426] to-transparent"
              aria-hidden
            />
            <figcaption className="absolute inset-x-0 bottom-0 p-6 text-white md:p-8">
              <p className="font-[family-name:var(--font-display)] text-2xl leading-tight font-semibold tracking-[-0.015em]">
                Built around real work
              </p>
              <p className="mt-2 text-[15px] leading-relaxed text-[#dce7f2]">
                Every course is written for the jobs Australian crews actually do, in Australian
                conditions.
              </p>
            </figcaption>
          </motion.figure>

          <div>
            <div
              className="hidden grid-cols-[9rem_minmax(0,1fr)_minmax(0,1.25fr)] md:grid"
              aria-hidden
            >
              <span />
              <span className="self-end px-4 pb-2 text-[15px] font-semibold text-slate-600">
                Classroom course
              </span>
              <span className="rounded-t-3xl bg-[#071426] px-7 pt-6 pb-2 font-semibold text-[#ffcf70]">
                CARSI online
              </span>
            </div>
            <ul>
              {ROWS.map((row, i) => (
                <li
                  key={row.topic}
                  className="mb-4 grid overflow-hidden rounded-3xl border border-slate-200 md:mb-0 md:grid-cols-[9rem_minmax(0,1fr)_minmax(0,1.25fr)] md:overflow-visible md:rounded-none md:border-0 md:border-t md:border-slate-200"
                >
                  <h3 className="px-5 pt-5 font-semibold text-slate-950 md:px-0 md:py-7">
                    {row.topic}
                  </h3>
                  <p className="px-5 pt-1 pb-5 text-[15px] leading-relaxed text-slate-600 md:px-4 md:py-7">
                    <span className="font-semibold md:sr-only">Classroom course: </span>
                    {row.classroom}
                  </p>
                  <div
                    className={`bg-[#071426] px-5 py-5 text-white md:px-7 md:py-7 ${i === ROWS.length - 1 ? 'md:rounded-b-3xl' : ''}`}
                  >
                    <p className="flex gap-3 font-[family-name:var(--font-display)] text-xl leading-snug font-semibold tracking-[-0.01em]">
                      <Check className="mt-1 h-5 w-5 shrink-0 text-[#ffb224]" aria-hidden />
                      <span>
                        <span className="sr-only">CARSI online: </span>
                        {row.carsi}
                      </span>
                    </p>
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-6 text-[15px] leading-relaxed text-slate-600">
              Finish a course and you get a certificate that employers, clients and insurers can
              check online.
            </p>
          </div>
        </div>

        <div className="mt-16 grid gap-10 md:mt-24 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end lg:gap-16">
          <ul aria-label="CARSI at a glance" className="grid grid-cols-3 gap-x-4 md:gap-x-6">
            {stats.map((stat, i) => (
              <motion.li
                key={stat.label}
                {...reveal(i)}
                className="border-t-2 border-slate-950 pt-5 text-slate-950"
              >
                <span className="block font-[family-name:var(--font-display)] text-[2.5rem] leading-none font-semibold tracking-[-0.04em] tabular-nums md:text-[4.5rem]">
                  {stat.value}
                </span>
                <span className="mt-3 block text-sm text-slate-600 md:text-base">{stat.label}</span>
              </motion.li>
            ))}
          </ul>
          <Link href="/courses" className={BUTTON_BLUE}>
            Browse the courses
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}
