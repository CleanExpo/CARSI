'use client';

import {
  animate,
  motion,
  useInView,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from 'framer-motion';
import { useEffect, useRef } from 'react';
import {
  LANDING_EASE,
  LANDING_VIEWPORT,
  REVEAL_VISIBLE,
  revealInitial,
  revealTransition,
} from '@/components/landing/landing-motion';

import { PUBLIC_SHELL_INNER_CLASS } from '@/components/landing/public-shell-width';

interface Stat {
  value: string;
  label: string;
}

/**
 * Whole-number stats ("12+", "70+") count up once when they scroll into view. The server
 * HTML and screen readers always get the real value; a stat already on screen at load is
 * never reset, so nothing flashes. Other values ("24/7") render as-is.
 */
function StatValue({ value }: { value: string }) {
  const match = /^(\d+)(\+?)$/.exec(value);
  const target = match ? Number(match[1]) : 0;
  const suffix = match?.[2] ?? '';
  const reduceMotion = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const armed = useRef(false);
  const inView = useInView(ref, LANDING_VIEWPORT);
  const count = useMotionValue(target);
  const text = useTransform(count, (v) => `${Math.round(v)}${suffix}`);

  useEffect(() => {
    if (!match || reduceMotion || !ref.current) return;
    if (ref.current.getBoundingClientRect().top > window.innerHeight * 0.9) {
      armed.current = true;
      count.set(0);
    }
    // Run once on mount: arming only makes sense before the stat has been seen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!inView || !armed.current) return;
    armed.current = false;
    const controls = animate(count, target, { duration: 1.4, ease: LANDING_EASE });
    return () => controls.stop();
  }, [inView, count, target]);

  if (!match) return <>{value}</>;
  return (
    <>
      <motion.span ref={ref} aria-hidden>
        {text}
      </motion.span>
      <span className="sr-only">{value}</span>
    </>
  );
}

/**
 * Slim proof strip. Typographic metrics with a hairline top and bottom, no
 * cards. Sits directly under the hero and carries the trust signal.
 */
export function HomeTrustStrip({ stats }: { stats: Stat[] }) {
  const reduceMotion = useReducedMotion();

  return (
    <section
      aria-label="CARSI at a glance"
      className="relative border-y border-slate-200/70 bg-white"
    >
      <div className={`${PUBLIC_SHELL_INNER_CLASS} py-8 md:py-10`}>
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="grid grid-cols-2 gap-x-8 gap-y-6 sm:grid-cols-4 sm:gap-x-0">
            {stats.map((stat, i) => (
              <motion.div
                key={stat.label}
                className="sm:border-l sm:border-slate-200/70 sm:pl-10 sm:first:border-l-0 sm:first:pl-0"
                initial={revealInitial(reduceMotion, 'sm')}
                whileInView={REVEAL_VISIBLE}
                viewport={LANDING_VIEWPORT}
                transition={revealTransition(i)}
              >
                <p className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.02em] text-slate-950 tabular-nums md:text-[1.85rem]">
                  <StatValue value={stat.value} />
                </p>
                <p className="mt-1 text-[10px] font-semibold tracking-[0.16em] text-slate-600 uppercase">
                  {stat.label}
                </p>
              </motion.div>
            ))}
          </div>

          <p className="shrink-0 text-sm font-medium text-slate-500 lg:max-w-[220px] lg:text-right">
            Trusted by cleaning and restoration teams across Australia
          </p>
        </div>
      </div>
    </section>
  );
}
