'use client';

import { ArrowRight, Check } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useMemo, useState } from 'react';

import { BUTTON_AMBER, BUTTON_OUTLINE } from '@/components/marketing/buttons';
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

/** The stages every pathway runs through, as one line of steps. */
export function JourneyLoopStrip() {
  return (
    <ol className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
      {customerJourneyLoopStages.map((stage, i) => (
        <li key={stage.id} className="border-t-2 border-[#146fc2] pt-5">
          <span className="text-sm font-semibold text-[#146fc2] tabular-nums">{i + 1}</span>
          <h3 className="mt-2 font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.01em] text-slate-950">
            {stage.title}
          </h3>
          <p className="mt-2 text-[15px] leading-relaxed text-slate-600">{stage.description}</p>
        </li>
      ))}
    </ol>
  );
}

/**
 * "Which one are you?" The reader picks their situation and gets a first course and a next step.
 * Sits on a dark ground. recommendedDisciplines are routing codes: the panel prints the subject in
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
    <div
      id="advisor"
      className="grid scroll-mt-20 gap-6 lg:grid-cols-[minmax(0,0.72fr)_minmax(0,1.28fr)] lg:gap-14"
    >
      <div role="group" aria-label="Choose your situation" className="flex flex-col">
        {pathwayAdvisorOptions.map((option) => {
          const active = option.id === selected.id;
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => setSelectedId(option.id)}
              aria-pressed={active}
              className={`flex min-h-16 flex-1 items-center justify-between gap-4 border-b border-white/20 py-3 text-left transition-colors first:border-t focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none ${
                active ? 'text-[#ffb224]' : 'text-white hover:text-[#ffcf70]'
              }`}
            >
              <span>
                <span className="block font-[family-name:var(--font-display)] text-2xl leading-tight font-semibold tracking-[-0.015em] md:text-[2rem]">
                  {option.label}
                </span>
                <span className="mt-1 block text-sm text-[#c6d5e6]">{option.eyebrow}</span>
              </span>
              <ArrowRight
                className={`h-6 w-6 shrink-0 transition ${active ? '' : '-translate-x-2 opacity-0'}`}
                aria-hidden
              />
            </button>
          );
        })}
      </div>

      <div
        aria-live="polite"
        className="overflow-hidden rounded-[2rem] bg-white text-slate-900 md:rounded-[2.5rem]"
      >
        <div className="relative h-48 bg-slate-200 md:h-64">
          <Image
            key={photo.src}
            src={photo.src}
            alt=""
            fill
            priority
            sizes="(min-width: 1024px) 54vw, 94vw"
            className="object-cover"
            style={{ objectPosition: photo.focus }}
          />
        </div>
        <div className="p-6 md:p-10">
          <h2 className="font-[family-name:var(--font-display)] text-3xl leading-[1.08] font-semibold tracking-[-0.02em] text-balance text-slate-950 md:text-[2.6rem]">
            {selected.title}
          </h2>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600">
            {selected.summary}
          </p>
          <div className="mt-7 grid gap-7 md:grid-cols-2 md:gap-10">
            <div>
              <h3 className="text-sm font-semibold text-slate-950">How to start</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-slate-600">
                <strong className="font-semibold text-slate-900">First step:</strong>{' '}
                {selected.firstAction}
              </p>
              <p className="mt-2 text-[15px] leading-relaxed text-slate-600">
                <strong className="font-semibold text-slate-900">Then:</strong> {selected.nextStep}
              </p>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-950">Best for</h3>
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
            <Link href={selected.primaryHref} className={BUTTON_AMBER}>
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
