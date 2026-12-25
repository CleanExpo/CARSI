'use client';

import type { ReactNode } from 'react';

import { PsychrometricPractice } from '@/components/lms/PsychrometricPractice';
import type { FieldLessonPart, FieldLessonSections } from '@/lib/lms/field-lesson';
import type { PsychrometricPracticeResource } from '@/lib/lms/psychrometric-practice';
import { cn } from '@/lib/utils';

const heading = 'font-[family-name:var(--font-display)] text-[1.7rem] leading-tight font-semibold';

/** Typography for authored lesson HTML. One place, so every part of every lesson matches. */
const copy = cn(
  'text-[17px] leading-[1.7] [&_p]:my-3 [&_strong]:font-bold',
  '[&_a]:text-[#146fc2] [&_a]:underline [&_a]:underline-offset-2',
  '[&_ul]:my-3 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5',
  '[&_ol]:my-3 [&_ol]:list-decimal [&_ol]:space-y-1.5 [&_ol]:pl-5',
  '[&_h4]:mt-6 [&_h4]:text-lg [&_h4]:font-bold',
  '[&_table]:my-4 [&_table]:w-full [&_table]:border-collapse',
  '[&_td]:border-t [&_td]:border-[#c3d3e6] [&_td]:py-2.5 [&_td]:pr-4 [&_td]:align-baseline',
  '[&_th]:pb-2 [&_th]:pr-4 [&_th]:text-left [&_th]:text-sm [&_th]:font-bold',
  '[&_td:last-child]:pr-0 [&_td:last-child]:text-right [&_td:last-child]:whitespace-nowrap',
  '[&_th:last-child]:pr-0 [&_th:last-child]:text-right',
  '[&_details]:my-2 [&_details]:border-t [&_details]:border-[#c3d3e6] [&_details]:py-3',
  '[&_summary]:min-h-11 [&_summary]:cursor-pointer [&_summary]:py-2 [&_summary]:font-semibold',
  '[&_figure]:my-0 [&_figcaption]:mt-2 [&_figcaption]:text-sm [&_img]:h-auto [&_img]:w-full [&_img]:rounded-md'
);

/** Worked examples: the answer column carries the weight. */
const worked = cn(
  '[&_td:last-child]:font-[family-name:var(--font-display)] [&_td:last-child]:text-lg',
  '[&_td:last-child]:font-semibold @3xl:[&_td:last-child]:text-xl'
);

function Copy({ html, className }: { html: string; className?: string }) {
  // `html` is a slice of the string sanitizeCourseHtml returned (see LessonPlayer).
  return <div className={cn(copy, className)} dangerouslySetInnerHTML={{ __html: html }} />;
}

function Band({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn('px-5 py-9 @3xl:px-10 @3xl:py-12', className)}>{children}</section>;
}

export function FieldLesson({
  title,
  sections,
  practice,
}: {
  title: string;
  sections: FieldLessonSections;
  practice: PsychrometricPracticeResource[];
}) {
  const part = (name: FieldLessonPart) => sections.parts[name] ?? '';
  return (
    <article className="@container overflow-hidden rounded-xl border border-slate-200 bg-white text-[#0f2036]">
      <header className="bg-[#041426] px-5 py-9 text-white @3xl:px-10 @3xl:py-12">
        <div className="grid items-center gap-8 @3xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div>
            <h1 className="font-[family-name:var(--font-display)] text-[2rem] leading-[1.12] font-semibold text-balance @3xl:text-[2.6rem]">
              {title}
            </h1>
            <Copy html={sections.intro} className="mt-4 text-[#dbe8f6] [&_a]:text-[#8cc8ff]" />
          </div>
          {sections.hero ? (
            <Copy
              html={sections.hero}
              className="[&_a]:text-[#8cc8ff] [&_figcaption]:text-[#a9c1da]"
            />
          ) : null}
        </div>
      </header>

      {/* Read in order on a phone. On a wide screen the diagram sits under the job, beside the idea. */}
      <Band>
        <div className="grid gap-x-12 gap-y-9 @3xl:grid-cols-2 @3xl:grid-rows-[auto_1fr]">
          <div>
            <h2 className={heading}>On the job</h2>
            <Copy html={part('On the job')} />
          </div>
          <div className="@3xl:row-span-2">
            <h2 className={heading}>The idea</h2>
            <Copy html={part('The idea')} />
          </div>
          <div>
            <h2 className={heading}>See it</h2>
            <Copy html={part('See it')} />
          </div>
        </div>
      </Band>

      <Band className="bg-[#eaf2fc]">
        <h2 className={heading}>Do it in metric</h2>
        <Copy html={part('Do it in metric')} className={worked} />
      </Band>

      {practice.map((resource, i) => (
        <Band key={`${title}-${i}`} className="bg-[#041426]">
          <h2 className={cn(heading, 'mb-2 text-white')}>{resource.label}</h2>
          <PsychrometricPractice resource={resource} />
        </Band>
      ))}

      <Band>
        <div className="grid gap-x-12 gap-y-8 @3xl:grid-cols-2">
          <div>
            <h2 className={heading}>Check yourself</h2>
            <Copy html={part('Check yourself')} />
          </div>
          <div>
            <h2 className={heading}>Do this on your next job</h2>
            <Copy html={part('Field download')} />
          </div>
        </div>
      </Band>

      <Band className="bg-[#eaf2fc]">
        <h2 className={heading}>Takeaway</h2>
        <Copy html={part('Takeaway')} className="max-w-prose text-lg" />
        {part('Sources for this lesson') ? (
          <div className="mt-8 border-t border-[#c3d3e6] pt-5">
            <h2 className="text-sm font-bold">Sources for this lesson</h2>
            <Copy
              html={part('Sources for this lesson')}
              className="text-sm leading-relaxed text-[#40566f] [&_li]:break-words"
            />
          </div>
        ) : null}
      </Band>
    </article>
  );
}
