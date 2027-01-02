'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, ArrowUpRight, Pause, Play } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';

import {
  LANDING_VIEWPORT,
  REVEAL_VISIBLE,
  revealInitial,
  revealTransition,
} from '@/components/landing/landing-motion';
import { PUBLIC_SHELL_INNER_CLASS } from '@/components/landing/public-shell-width';
import { BUTTON_AMBER, BUTTON_ON_DARK } from '@/components/marketing/buttons';
import { disciplineTabToParam } from '@/lib/catalogue/discipline-param';
import { IICRC_APPROVED_CEC_PROVIDER } from '@/lib/iicrc/approved-wording';
import { TOPICS } from '@/lib/marketing/topics';

const SLIDE_MS = 5500;

/**
 * Full-screen homepage hero. The subjects CARSI teaches run along the bottom; each one changes the
 * job in the photo and opens its courses. It moves on by itself until the reader points at a
 * subject, tabs to one or presses pause, and never under reduced motion.
 */
export function AnimatedHero() {
  const reduceMotion = useReducedMotion();
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  // Only the first photo is in the server HTML; the rest load once the page is running.
  const [ready, setReady] = useState(false);
  const playing = ready && !paused && !held && !reduceMotion;

  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), 600);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => setActive((i) => (i + 1) % TOPICS.length), SLIDE_MS);
    return () => window.clearTimeout(timer);
  }, [playing, active]);

  return (
    <section
      className="relative isolate flex flex-col justify-end overflow-hidden bg-[#071426] text-white lg:min-h-[min(calc(100svh-4.5rem),62rem)]"
      aria-label="CARSI homepage hero"
    >
      <div className="absolute inset-0 -z-10" aria-hidden>
        <div className="absolute inset-0 bg-[linear-gradient(180deg,#0b2038_0%,#071426_100%)]" />
        {TOPICS.map((topic, i) =>
          i === 0 || ready ? (
            <Image
              key={topic.tab}
              src={topic.photo}
              alt=""
              fill
              priority={i === 0}
              sizes="100vw"
              style={{ objectPosition: topic.focus }}
              className={`object-cover transition-[opacity,scale] duration-[1400ms] ease-out motion-reduce:transition-none ${
                i === active ? 'scale-100 opacity-100' : 'scale-110 opacity-0'
              }`}
            />
          ) : null
        )}
        <div className="home-hero-shade absolute inset-0" />
      </div>

      <div className={`${PUBLIC_SHELL_INNER_CLASS} pt-24 pb-10 lg:pt-16 lg:pb-8`}>
        <p className="text-sm font-semibold text-[#ffcf70]">
          Online restoration and cleaning training, made in Australia
        </p>
        {/* Painted in the server HTML: this headline is the largest paint. */}
        <h1 className="mt-5 max-w-[15ch] font-[family-name:var(--font-display)] text-[clamp(2.75rem,min(7.4vw,11.5svh),6.9rem)] leading-[0.98] font-semibold tracking-[-0.04em] text-balance">
          Become the technician every job site trusts.
        </h1>
        <p className="mt-6 max-w-xl text-base leading-relaxed text-pretty text-[#dce7f2] md:text-lg">
          CARSI trains Australia&apos;s cleaning and restoration professionals online. Study around
          the roster, earn CARSI designations, and hold credentials any client, employer, or insurer
          can verify in seconds.
        </p>
        <div className="mt-7 flex flex-col gap-3 sm:flex-row">
          <Link href="/courses" className={BUTTON_AMBER}>
            Start learning free
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
          <Link href="/pathways" className={BUTTON_ON_DARK}>
            Find my pathway
          </Link>
        </div>
        <p className="mt-5 text-sm text-[#dce7f2]">
          {IICRC_APPROVED_CEC_PROVIDER}. Free courses need no card.
        </p>
      </div>

      <div className={`${PUBLIC_SHELL_INNER_CLASS} pb-8 lg:pb-6`}>
        <div className="mb-2 flex items-center justify-between gap-4">
          <h2 className="text-sm font-semibold text-white">What is the job?</h2>
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-sm text-[#dce7f2] transition hover:text-white focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none motion-reduce:hidden"
          >
            {paused ? (
              <Play className="h-3.5 w-3.5" aria-hidden />
            ) : (
              <Pause className="h-3.5 w-3.5" aria-hidden />
            )}
            {paused ? 'Play photos' : 'Pause photos'}
          </button>
        </div>
        <ul
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 lg:gap-5"
          onMouseLeave={() => setHeld(false)}
          onBlur={() => setHeld(false)}
        >
          {TOPICS.map((topic, i) => {
            const pick = () => {
              setActive(i);
              setHeld(true);
            };
            return (
              <li key={topic.tab} className={i === 4 ? 'sm:col-span-2 lg:col-span-1' : ''}>
                <Link
                  href={`/courses?discipline=${disciplineTabToParam(topic.tab)}#catalogue`}
                  onMouseEnter={pick}
                  onFocus={pick}
                  className="group relative block h-full border-t border-white/30 py-4 pr-8 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none lg:py-5"
                >
                  <span
                    key={i === active && playing ? 'run' : 'rest'}
                    className={`absolute inset-x-0 -top-px h-[3px] origin-left bg-[#ffb224] ${
                      i === active ? (playing ? 'home-hero-timer' : 'scale-x-100') : 'scale-x-0'
                    }`}
                    aria-hidden
                  />
                  <span className="block font-[family-name:var(--font-display)] text-xl leading-tight font-semibold">
                    {topic.label}
                  </span>
                  <span className="mt-1.5 block text-sm leading-snug text-[#dce7f2]">
                    {topic.line}
                  </span>
                  <ArrowUpRight
                    className="absolute top-4 right-1 h-5 w-5 text-white/70 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#ffb224] lg:top-5"
                    aria-hidden
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

interface AnimatedCardProps {
  children: ReactNode;
  index: number;
}

export function AnimatedCard({ children, index }: AnimatedCardProps) {
  const reduceMotion = useReducedMotion();
  // Cards rise and settle from a hair below full size: a little depth, no layout movement.
  // Stagger restarts per row of three so lower rows don't wait behind the first.
  return (
    <motion.div
      initial={revealInitial(reduceMotion, 'md', { depth: true })}
      whileInView={REVEAL_VISIBLE}
      viewport={LANDING_VIEWPORT}
      transition={revealTransition(index % 3)}
    >
      {children}
    </motion.div>
  );
}
