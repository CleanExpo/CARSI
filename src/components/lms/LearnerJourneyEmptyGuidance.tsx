import { ArrowRight, BookOpen, Route } from 'lucide-react';
import Link from 'next/link';

import { CARSI_LEARNER_CARD_LINK } from '@/lib/interaction-tokens';
import { cn } from '@/lib/utils';

/**
 * Shown when the learner has no enrolments — grounded CTAs only (catalogue + pathways).
 */
export function LearnerJourneyEmptyGuidance({ className = '' }: { className?: string }) {
  return (
    <section
      className={`learner-home-surface learner-home-card rounded-[1.25rem] px-6 py-7 sm:px-8 ${className}`}
      data-testid="learner-journey-empty"
      aria-labelledby="journey-empty-heading"
    >
      <p className="text-[11px] font-semibold tracking-[0.18em] text-sky-300/90 uppercase">
        Getting started
      </p>
      <h2 id="journey-empty-heading" className="mt-2 text-[1.05rem] font-semibold text-white">
        Enrol in a course to see your next steps
      </h2>
      <p className="mt-2 max-w-xl text-[14px] leading-relaxed text-slate-300/80">
        CARSI uses your enrolments, lesson progress, and quiz results to suggest what to do next.
        Nothing appears here until you have at least one active course.
      </p>
      <ul className="mt-6 grid gap-3 sm:grid-cols-2">
        <li>
          <Link
            href="/dashboard/courses"
            className={cn(
              'learner-home-inset flex h-full flex-col rounded-xl px-5 py-5',
              CARSI_LEARNER_CARD_LINK
            )}
          >
            <BookOpen className="h-5 w-5 text-sky-300" aria-hidden />
            <span className="mt-3 font-semibold text-white">Browse the catalogue</span>
            <span className="mt-1 flex-1 text-sm text-slate-300/75">
              Find restoration courses that match your role and discipline.
            </span>
            <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-sky-200">
              Open courses
              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </span>
          </Link>
        </li>
        <li>
          <Link
            href="/pathways"
            className={cn(
              'learner-home-inset flex h-full flex-col rounded-xl px-5 py-5',
              CARSI_LEARNER_CARD_LINK
            )}
          >
            <Route className="h-5 w-5 text-sky-300" aria-hidden />
            <span className="mt-3 font-semibold text-white">Explore pathways</span>
            <span className="mt-1 flex-1 text-sm text-slate-300/75">
              Structured sequences when you are planning a full training path.
            </span>
            <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-sky-200">
              View pathways
              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </span>
          </Link>
        </li>
      </ul>
    </section>
  );
}
