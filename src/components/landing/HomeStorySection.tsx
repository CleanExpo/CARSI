'use client';

import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from 'framer-motion';
import Image from 'next/image';
import { Fragment, useRef, useState } from 'react';

import {
  LANDING_EASE,
  LANDING_SPRING,
  REVEAL_VISIBLE,
  revealInitial,
} from '@/components/landing/landing-motion';
import {
  LANDING_EYEBROW_CLASS,
  LANDING_STATEMENT_CLASS,
  PUBLIC_SHELL_INNER_CLASS,
} from '@/components/landing/public-shell-width';
import { getPageScene, type PageSceneKey } from '@/lib/marketing/page-scenes';

/** The opening statement. `strong` phrases end darker than the rest. */
const STATEMENT: readonly { text: string; strong?: boolean }[] = [
  { text: 'Most training asks a technician to' },
  { text: 'leave the tools', strong: true },
  { text: ', travel to a classroom, and give up' },
  { text: 'a day of income', strong: true },
  { text: '. CARSI was built so the industry can' },
  { text: 'keep working while it keeps learning', strong: true },
  { text: '.' },
];

const PRINCIPLES: readonly { title: string; body: string; scene: PageSceneKey }[] = [
  {
    title: 'Built around real work',
    body: 'Every course is written for the jobs Australian crews actually do, in Australian conditions, to Australian standards.',
    scene: 'whole-job',
  },
  {
    title: 'Proof, not participation',
    body: 'Assessments lead to certificates and CARSI designations that employers, clients, and insurers can check for themselves.',
    scene: 'courses',
  },
  {
    title: 'One place for a career',
    body: 'From a first job on the tools to advanced practice, structured pathways connect every stage of a restoration career.',
    scene: 'pathways',
  },
];

/** One word of the statement, brought up to full strength as the reader reaches it. */
function StatementWord({
  word,
  strong,
  at,
  progress,
}: {
  word: string;
  strong?: boolean;
  at: number;
  progress: MotionValue<number>;
}) {
  const opacity = useTransform(progress, [at, at + 0.12], [0.35, 1]);
  return (
    <motion.span className={strong ? 'font-medium text-[#146fc2]' : undefined} style={{ opacity }}>
      {word}
    </motion.span>
  );
}

function Statement() {
  const reduceMotion = useReducedMotion();
  const ref = useRef<HTMLParagraphElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 88%', 'end 48%'] });
  const words = STATEMENT.flatMap(({ text, strong }, part) =>
    text.split(' ').map((word, i) => ({
      word,
      strong,
      // A part that opens with punctuation joins the word before it.
      space: !(i === 0 && (part === 0 || /^[,.]/.test(word))),
    }))
  );

  return (
    <p
      ref={ref}
      className={`mt-8 max-w-5xl text-balance text-slate-900 ${LANDING_STATEMENT_CLASS} lg:text-[3.1rem] lg:leading-[1.18]`}
    >
      {words.map(({ word, strong, space }, i) => (
        <Fragment key={i}>
          {space ? ' ' : null}
          {reduceMotion ? (
            <span className={strong ? 'font-medium text-[#146fc2]' : undefined}>{word}</span>
          ) : (
            <StatementWord
              word={word}
              strong={strong}
              at={(i / words.length) * 0.88}
              progress={scrollYProgress}
            />
          )}
        </Fragment>
      ))}
    </p>
  );
}

/**
 * Narrative band. The statement brightens word by word, then the three principles scroll past a
 * pinned job-site photo that changes with each one. On phones each principle carries its own photo.
 */
export function HomeStorySection() {
  const reduceMotion = useReducedMotion();
  const [active, setActive] = useState(0);

  return (
    <section
      aria-labelledby="home-story-heading"
      className="relative border-t border-slate-200/70 bg-white py-20 md:py-32"
    >
      <div className={PUBLIC_SHELL_INNER_CLASS}>
        <p className={LANDING_EYEBROW_CLASS}>Why CARSI exists</p>
        <h2 id="home-story-heading" className="sr-only">
          Why CARSI exists
        </h2>
        <Statement />

        <div className="mt-16 lg:mt-28 lg:grid lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-20">
          <ol className="space-y-16 lg:space-y-0">
            {PRINCIPLES.map((principle, i) => {
              const scene = getPageScene(principle.scene);
              return (
                <motion.li
                  key={principle.title}
                  className="lg:flex lg:min-h-[72vh] lg:flex-col lg:justify-center"
                  onViewportEnter={() => setActive(i)}
                  viewport={{ margin: '-45% 0px -45% 0px' }}
                >
                  <div className="relative mb-7 aspect-[16/10] overflow-hidden rounded-3xl bg-slate-200 lg:hidden">
                    <Image
                      src={scene.src}
                      alt={scene.alt}
                      fill
                      sizes="94vw"
                      className="object-cover"
                    />
                  </div>
                  <motion.div
                    initial={revealInitial(reduceMotion, 'sm')}
                    whileInView={REVEAL_VISIBLE}
                    viewport={{ once: true, margin: '0px 0px -10% 0px' }}
                    transition={LANDING_SPRING}
                  >
                    <h3
                      className={`font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.015em] text-slate-950 transition-colors duration-500 md:text-[2.1rem] md:leading-[1.15] ${
                        active === i ? '' : 'lg:text-slate-500'
                      }`}
                    >
                      {principle.title}
                    </h3>
                    <p className="mt-4 max-w-md text-[15px] leading-relaxed text-slate-600 md:text-base">
                      {principle.body}
                    </p>
                  </motion.div>
                </motion.li>
              );
            })}
          </ol>

          <div className="hidden lg:block">
            <div className="sticky top-[14vh] h-[72vh] overflow-hidden rounded-[2.5rem] bg-slate-200 shadow-[0_60px_120px_-60px_rgba(15,23,42,0.5)]">
              {PRINCIPLES.map((principle, i) => {
                const scene = getPageScene(principle.scene);
                const shown = active === i;
                return (
                  <motion.div
                    key={principle.scene}
                    className="absolute inset-0"
                    aria-hidden={!shown}
                    initial={false}
                    animate={{ opacity: shown ? 1 : 0, scale: shown ? 1 : 1.1 }}
                    transition={{ duration: reduceMotion ? 0 : 0.9, ease: LANDING_EASE }}
                  >
                    <Image
                      src={scene.src}
                      alt={scene.alt}
                      fill
                      sizes="(min-width: 1024px) 52vw, 1px"
                      className="object-cover"
                    />
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
