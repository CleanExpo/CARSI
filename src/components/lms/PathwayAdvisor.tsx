'use client';

import { ArrowRight, Check } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useMemo, useState } from 'react';

import { BUTTON_BLUE, BUTTON_OUTLINE } from '@/components/marketing/buttons';
import { customerJourneyLoopStages, pathwayAdvisorOptions } from '@/lib/customer-journey-loop';
import { IICRC_DISCIPLINE_SHORT } from '@/lib/iicrc-discipline-display';

const PHOTOS: Record<string, { src: string; focus?: string }> = {
  'new-operator': { src: '/images/courses/carpet-cleaning-basics.webp', focus: '50% 30%' },
  'cec-renewal': { src: '/images/courses/intro-digital-moisture-mapping.webp' },
  'water-restoration': { src: '/images/courses/intro-water-extraction.webp', focus: '50% 10%' },
  'team-owner': { src: '/images/courses/team-leadership.webp', focus: '50% 14%' },
  'facility-risk': { src: '/images/courses/hard-floor-cleaning.webp', focus: '50% 20%' },
};
const DEFAULT_PHOTO = { src: '/images/courses/communication-skills.webp', focus: undefined };

/** The stages every pathway runs through, as a numbered list. */
export function JourneyLoopStrip() {
  return (
    <ol className="border-t border-slate-300">
      {customerJourneyLoopStages.map((stage, i) => (
        <li
          key={stage.id}
          className="grid grid-cols-[3rem_1fr] items-baseline gap-x-5 border-b border-slate-300 py-5 sm:grid-cols-[3rem_9rem_1fr]"
        >
          <span
            className="font-[family-name:var(--font-display)] text-3xl leading-none font-semibold text-[#0f5fa8]"
            aria-hidden
          >
            {i + 1}
          </span>
          <h3 className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.015em] text-slate-950">
            {stage.title}
          </h3>
          <p className="col-start-2 mt-1 text-[15px] leading-relaxed text-slate-600 sm:col-start-3 sm:mt-0">
            {stage.description}
          </p>
        </li>
      ))}
    </ol>
  );
}

/**
 * "Which one are you?" The reader picks their situation and gets a first course and a next step.
 * Photo tiles on top, the chosen one's plan below. recommendedDisciplines are routing codes: the panel prints the subject in
 * plain English and never the code, because CARSI courses are not branded with IICRC acronyms.
 */
export function PathwayAdvisor() {
  const [selectedId, setSelectedId] = useState(pathwayAdvisorOptions[0]?.id ?? '');
  const selected = useMemo(
    () => pathwayAdvisorOptions.find((o) => o.id === selectedId) ?? pathwayAdvisorOptions[0],
    [selectedId]
  );
  if (!selected) return null;

  const photo = PHOTOS[selected.id] ?? DEFAULT_PHOTO;
  const subjects = [
    ...new Set(
      selected.recommendedDisciplines.map((code) => IICRC_DISCIPLINE_SHORT[code]).filter(Boolean)
    ),
  ];

  return (
    <div>
      <div
        role="group"
        aria-label="Choose your situation"
        className="-mx-3 flex snap-x scroll-px-3 [scrollbar-width:none] gap-3 overflow-x-auto px-3 py-1 lg:mx-0 lg:grid lg:grid-cols-5 lg:gap-4 lg:px-0"
      >
        {pathwayAdvisorOptions.map((option) => {
          const active = option.id === selected.id;
          const tile = PHOTOS[option.id] ?? DEFAULT_PHOTO;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => setSelectedId(option.id)}
              aria-pressed={active}
              className={`group relative flex h-52 w-36 shrink-0 snap-start flex-col justify-end overflow-hidden rounded-[1.75rem] bg-[#071426] p-4 text-left text-white transition-shadow focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-[#146fc2] lg:h-72 lg:w-auto lg:p-5 ${
                active ? 'ring-4 ring-[#146fc2]' : ''
              }`}
            >
              <Image
                src={tile.src}
                alt=""
                fill
                sizes="(min-width: 1024px) 18vw, 9rem"
                className="object-cover transition-transform duration-700 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                style={{ objectPosition: tile.focus }}
              />
              <span
                className={`absolute inset-0 bg-gradient-to-t from-15% via-55% to-transparent ${
                  active ? 'from-[#0f5fa8] via-[#0f5fa8]/70' : 'from-[#071426] via-[#071426]/70'
                }`}
                aria-hidden
              />
              <span className="relative block font-[family-name:var(--font-display)] text-2xl leading-tight font-semibold tracking-[-0.015em]">
                {option.label}
              </span>
              <span className="relative mt-1 block text-sm">{option.eyebrow}</span>
            </button>
          );
        })}
      </div>

      <div
        aria-live="polite"
        className="mt-5 grid overflow-hidden rounded-[2rem] bg-white text-slate-900 lg:mt-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]"
      >
        <div className="relative hidden bg-slate-200 lg:block">
          <Image
            key={photo.src}
            src={photo.src}
            alt=""
            fill
            sizes="(min-width: 1024px) 36vw, 1px"
            className="object-cover"
            style={{ objectPosition: photo.focus }}
          />
        </div>
        <div className="p-7 md:p-12">
          <h3 className="font-[family-name:var(--font-display)] text-3xl leading-[1.08] font-semibold tracking-[-0.02em] text-balance text-slate-950 md:text-[2.6rem]">
            {selected.title}
          </h3>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600">
            {selected.summary}
          </p>
          <div className="mt-7 grid gap-7 md:grid-cols-2 md:gap-10">
            <div>
              <h4 className="text-base font-semibold text-slate-950">How to start</h4>
              <p className="mt-2 text-[15px] leading-relaxed text-slate-600">
                <strong className="font-semibold text-slate-900">First step:</strong>{' '}
                {selected.firstAction}
              </p>
              <p className="mt-2 text-[15px] leading-relaxed text-slate-600">
                <strong className="font-semibold text-slate-900">Then:</strong> {selected.nextStep}
              </p>
            </div>
            <div>
              <h4 className="text-base font-semibold text-slate-950">Best for</h4>
              <ul className="mt-2 space-y-1.5">
                {selected.bestFor.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-[15px] text-slate-600">
                    <Check className="mt-1 h-4 w-4 shrink-0 text-[#146fc2]" aria-hidden />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <p className="mt-6 text-[15px] leading-relaxed text-slate-600">
            <strong className="font-semibold text-slate-900">Subjects:</strong>{' '}
            {subjects.join(', ')}
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Link href={selected.primaryHref} className={BUTTON_BLUE}>
              {selected.primaryLabel}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <Link href={selected.secondaryHref} className={BUTTON_OUTLINE}>
              {selected.secondaryLabel}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
