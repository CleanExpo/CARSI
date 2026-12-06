'use client';

import { AlertCircle, Award, BookOpen, Compass, Sparkles, Target } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { apiClient } from '@/lib/api/client';
import { COURSE_CTA_EVENT } from '@/lib/analytics/carsi-events';
import { dash } from '@/lib/dashboard-light-ui';
import { hasLearnerJourneyContent } from '@/lib/lms/learner-journey-content';
import { CARSi_LEARNER_CARD_LINK } from '@/lib/interaction-tokens';
import { cn } from '@/lib/utils';
import type { LearnerLearningJourneyPayload } from '@/types/learner-learning-journey';

const sidebarLinkClass =
  'group block rounded-lg border border-slate-200/80 bg-white/80 px-3 py-2.5 transition hover:border-sky-300 hover:bg-sky-50/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500';

const dashboardLinkClass = cn(
  'learner-home-inset group flex h-full flex-col rounded-xl px-5 py-5',
  CARSi_LEARNER_CARD_LINK
);

type Props = {
  courseSlug?: string;
  variant?: 'sidebar' | 'dashboard';
  className?: string;
  /** When provided (e.g. server-rendered home), skip client fetch. */
  initialJourney?: LearnerLearningJourneyPayload | null;
};

function courseCatalogHref(slug: string): string {
  return `/dashboard/courses/${encodeURIComponent(slug)}`;
}

export function LearnerLearningJourneyPanel({
  courseSlug,
  variant = 'sidebar',
  className = '',
  initialJourney = undefined,
}: Props) {
  const [journey, setJourney] = useState<LearnerLearningJourneyPayload | null>(
    initialJourney ?? null
  );
  const [loading, setLoading] = useState(initialJourney === undefined);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (initialJourney !== undefined) return;
    let cancelled = false;
    const qs = courseSlug ? `?course=${encodeURIComponent(courseSlug)}` : '';
    void apiClient
      .get<LearnerLearningJourneyPayload>(`/api/lms/recommendations/learning-journey${qs}`)
      .then((data) => {
        if (!cancelled) {
          setJourney(data);
          setLoadError(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setJourney(null);
          setLoadError(true);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [courseSlug, initialJourney]);

  const surface =
    variant === 'dashboard'
      ? 'learner-home-surface learner-home-card rounded-[1.25rem] p-5 sm:p-6'
      : 'rounded-[1.25rem] border border-sky-200/25 bg-gradient-to-b from-sky-50/90 to-white p-4 shadow-sm ring-1 ring-sky-100/80';

  if (loading) {
    return (
      <div className={cn(surface, className)} role="status" aria-live="polite" aria-busy="true">
        <div className="h-4 w-2/3 animate-pulse rounded bg-slate-200/80" />
        <div className="mt-3 h-3 w-full animate-pulse rounded bg-slate-100" />
        <div className="mt-2 h-3 w-5/6 animate-pulse rounded bg-slate-100" />
        <p className="sr-only">Preparing your learning journey</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className={cn(surface, className)} role="alert">
        <p className="flex items-center gap-2 text-sm text-slate-600">
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" aria-hidden />
          We could not load personalised steps. Refresh or continue from the course outline.
        </p>
      </div>
    );
  }

  if (!journey || !hasLearnerJourneyContent(journey)) return null;

  const isDashboard = variant === 'dashboard';
  const linkClass = isDashboard ? dashboardLinkClass : sidebarLinkClass;
  const titleClass = isDashboard
    ? 'text-[1.05rem] font-semibold text-white'
    : 'text-sm font-semibold text-slate-900';
  const reasonClass = isDashboard
    ? 'mt-2 flex-1 text-[14px] leading-6 text-slate-300/80'
    : 'mt-1 text-xs leading-snug text-slate-600';
  const sectionHeadingClass = isDashboard
    ? 'text-[11px] font-semibold tracking-[0.2em] text-sky-300/90 uppercase'
    : 'text-xs font-semibold tracking-wide text-slate-500 uppercase';
  const headlineClass = isDashboard
    ? 'mt-1 text-[14px] leading-relaxed text-slate-300/90'
    : 'mt-1 text-sm leading-relaxed text-slate-700';

  return (
    <aside
      className={cn(surface, className)}
      data-testid="learner-learning-journey"
      aria-label="Your learning journey"
    >
      <div className="flex items-start gap-2">
        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-sky-500" aria-hidden />
        <div className="min-w-0">
          <p
            className={
              variant === 'dashboard'
                ? 'text-[11px] font-semibold tracking-[0.18em] text-sky-300/90 uppercase'
                : dash.eyebrow
            }
          >
            Smart learning
          </p>
          {journey.headline ? (
            <p className={headlineClass}>{journey.headline}</p>
          ) : (
            <p className={headlineClass}>
              Personalised next steps for your enrolled courses.
            </p>
          )}
        </div>
      </div>

      {journey.milestones.length > 0 ? (
        <section className="mt-4" aria-labelledby="journey-milestones-heading">
          <h3 id="journey-milestones-heading" className={sectionHeadingClass}>
            Recent milestones
          </h3>
          <ul className={cn('mt-2', isDashboard ? 'grid gap-3 sm:grid-cols-2' : 'space-y-2')}>
            {journey.milestones.map((m) => (
              <li key={m.id}>
                <Link href={m.href} className={linkClass}>
                  <p className={cn('flex items-center gap-1.5', titleClass)}>
                    <Award
                      className={cn(
                        'h-3.5 w-3.5 shrink-0',
                        isDashboard ? 'text-emerald-300' : 'text-emerald-600'
                      )}
                      aria-hidden
                    />
                    {m.title} · {m.course_title}
                  </p>
                  <p className={reasonClass}>{m.reason}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {journey.activity_nudges.length > 0 ? (
        <section className="mt-4" aria-labelledby="journey-activities-heading">
          <h3 id="journey-activities-heading" className={sectionHeadingClass}>
            Practice &amp; progress
          </h3>
          <ul
            className={cn(
              'mt-2',
              isDashboard ? 'grid w-full gap-4 sm:grid-cols-2' : 'space-y-2'
            )}
          >
            {journey.activity_nudges.slice(0, isDashboard ? 2 : 3).map((n) => (
              <li key={n.id}>
                <Link
                  href={n.href}
                  className={linkClass}
                  data-carsi-event={COURSE_CTA_EVENT}
                  data-carsi-context={`learner-journey:${n.kind}:${n.id}`}
                >
                  {isDashboard ? (
                    <p className="text-[11px] font-semibold tracking-[0.2em] text-sky-300/90 uppercase">
                      {n.kind === 'interactive' ? 'Hands-on practice' : 'Continue course'}
                    </p>
                  ) : null}
                  <p className={cn('flex items-center gap-1.5', titleClass, isDashboard && 'mt-2')}>
                    {n.id.startsWith('resume-') ? (
                      <Compass
                        className={cn('h-3.5 w-3.5 shrink-0', isDashboard ? 'text-sky-300' : 'text-sky-600')}
                        aria-hidden
                      />
                    ) : n.kind === 'interactive' ? (
                      <Target
                        className={cn('h-3.5 w-3.5 shrink-0', isDashboard ? 'text-sky-300' : 'text-sky-600')}
                        aria-hidden
                      />
                    ) : n.kind === 'quiz' ? (
                      <BookOpen
                        className={cn('h-3.5 w-3.5 shrink-0', isDashboard ? 'text-sky-300' : 'text-sky-600')}
                        aria-hidden
                      />
                    ) : (
                      <Compass
                        className={cn('h-3.5 w-3.5 shrink-0', isDashboard ? 'text-sky-300' : 'text-sky-600')}
                        aria-hidden
                      />
                    )}
                    {n.title}
                  </p>
                  <p className={reasonClass}>{n.reason}</p>
                  {isDashboard ? (
                    <span className="mt-4 inline-flex items-center gap-1.5 text-[14px] font-semibold text-sky-200 transition group-hover:text-white">
                      Open
                    </span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {journey.skill_gaps.length > 0 ? (
        <section className="mt-4" aria-labelledby="journey-gaps-heading">
          <h3
            id="journey-gaps-heading"
            className={
              isDashboard
                ? 'text-[11px] font-semibold tracking-[0.2em] text-amber-200/90 uppercase'
                : 'text-xs font-semibold tracking-wide text-amber-800/80 uppercase'
            }
          >
            Focus areas
          </h3>
          <ul className={cn('mt-2', isDashboard ? 'grid gap-4 sm:grid-cols-2' : 'space-y-2')}>
            {(isDashboard ? journey.skill_gaps.slice(0, 1) : journey.skill_gaps).map((g) => (
              <li
                key={g.id}
                className={
                  isDashboard
                    ? cn(dashboardLinkClass, 'border-amber-500/25')
                    : 'rounded-lg border border-amber-200/60 bg-amber-50/60 px-3 py-2 text-xs text-amber-950'
                }
              >
                <p
                  className={cn(
                    'font-semibold tabular-nums',
                    isDashboard ? titleClass : 'text-xs text-amber-950'
                  )}
                >
                  {g.quiz_title} · {g.score_percent}%
                </p>
                <p className={isDashboard ? reasonClass : 'mt-1 text-amber-900/90'}>{g.reason}</p>
                <Link
                  href={g.href}
                  data-carsi-event={COURSE_CTA_EVENT}
                  data-carsi-context={`learner-journey:skill-gap:${g.id}`}
                  className={
                    isDashboard
                      ? 'mt-4 inline-flex items-center gap-1.5 text-[14px] font-semibold text-sky-200 transition hover:text-white'
                      : 'mt-2 inline-flex text-[13px] font-semibold text-amber-950 underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700'
                  }
                >
                  Revisit lesson
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {journey.pathway_next ? (
        <section className="mt-4 border-t border-slate-200/80 pt-4">
          <p className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500 uppercase">
            Pathway
            {journey.pathway_next.source === 'database' && journey.pathway_next.pathway_title ? (
              <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold tracking-normal text-sky-800 normal-case">
                {journey.pathway_next.pathway_title}
              </span>
            ) : null}
          </p>
          <Link
            href={courseCatalogHref(journey.pathway_next.slug)}
            data-carsi-event={COURSE_CTA_EVENT}
            data-carsi-context={`learner-journey:pathway:${journey.pathway_next.slug}`}
            className={cn(
              'mt-2 block text-sm font-semibold hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500',
              isDashboard ? 'text-sky-200 hover:text-white' : 'text-[#146fc2]'
            )}
          >
            {journey.pathway_next.title}
          </Link>
          <p className={cn('mt-1 leading-snug', isDashboard ? 'text-[14px] text-slate-300/80' : 'text-xs text-slate-600')}>
            {journey.pathway_next.reason}
          </p>
        </section>
      ) : null}

      {journey.course_recommendations.length > 0 ? (
        <section
          className={cn(
            'mt-4 border-t pt-4',
            isDashboard ? 'border-white/10' : 'border-slate-200/80'
          )}
        >
          <p className={sectionHeadingClass}>Also consider</p>
          <ul className={cn('mt-2', isDashboard ? 'grid gap-3 sm:grid-cols-2' : 'space-y-3')}>
            {journey.course_recommendations.slice(0, isDashboard ? 2 : 1).map((c) => (
              <li key={c.slug}>
                <Link
                  href={courseCatalogHref(c.slug)}
                  data-carsi-event={COURSE_CTA_EVENT}
                  data-carsi-context={`learner-journey:recommendation:${c.slug}`}
                  className={
                    isDashboard
                      ? dashboardLinkClass
                      : 'block text-sm font-semibold text-slate-900 hover:text-[#146fc2] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500'
                  }
                >
                  <p className={isDashboard ? titleClass : undefined}>{c.title}</p>
                  <p className={isDashboard ? reasonClass : 'mt-1 text-xs leading-snug text-slate-600'}>
                    {c.reason}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </aside>
  );
}