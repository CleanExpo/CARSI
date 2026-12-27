import { ArrowRight, CheckCircle2, Compass, Map } from 'lucide-react';
import Link from 'next/link';

import { DashboardPageReady } from '@/components/dashboard/DashboardPageReady';
import { DashboardPathwayCard } from '@/components/lms/DashboardPathwayCard';
import { PathwayAdvisor } from '@/components/lms/PathwayAdvisor';
import { publicPathwayTarget } from '@/lib/iicrc-discipline-display';
import { dashPathways } from '@/lib/lms/dashboard-pathways-ui';
import {
  isPathwayActive,
  nextCourseInPathway,
  progressForSlug,
  type DashboardPathwaysPayload,
} from '@/lib/server/dashboard-pathways-data';
import type { PathwayProgressRow } from '@/lib/server/pathway-progress';

const { main, surface, inset, kicker, heading, muted, btn, btnGhost, linkCta } = dashPathways;

function ProgressTrack({ percent }: { percent: number }) {
  const pct = Math.min(100, Math.max(0, Math.round(percent)));
  return (
    <div
      className="learner-home-bar h-2 overflow-hidden rounded-full bg-white/10"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
    >
      <i
        className="block h-full rounded-full bg-gradient-to-r from-sky-300 to-[#2490ed]"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

function ActivePathwayPanel({ row }: { row: PathwayProgressRow }) {
  const next = nextCourseInPathway(row);
  const courses = [...(row.courses ?? [])].sort((a, b) => a.order_index - b.order_index);

  return (
    <article className={`${surface} flex h-full flex-col`}>
      <div className="flex flex-1 flex-col gap-6 p-7 lg:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className={kicker}>In progress</p>
            <h2 className={`mt-2 text-[1.35rem] leading-snug sm:text-[1.5rem] ${heading}`}>
              {row.title}
            </h2>
            {publicPathwayTarget(row.target_certification) ? (
              <p className={`mt-1 text-[13px] ${muted}`}>
                {publicPathwayTarget(row.target_certification)}
              </p>
            ) : null}
          </div>
          <p className="text-[2rem] leading-none font-semibold text-sky-200 tabular-nums">
            {row.progress_percent}
            <span className="text-base text-slate-400">%</span>
          </p>
        </div>
        <ProgressTrack percent={row.progress_percent} />
        <p className={`text-[13px] ${muted}`}>
          {row.courses_completed} of {row.courses_total} courses complete in this pathway
        </p>
        <ul className="space-y-2">
          {courses.slice(0, 5).map((c) => (
            <li key={c.course_id}>
              <Link
                href={
                  c.enrolled
                    ? `/dashboard/learn/${encodeURIComponent(c.course_slug)}`
                    : `/dashboard/courses/${encodeURIComponent(c.course_slug)}`
                }
                className={`${inset} flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition hover:border-sky-200/30`}
              >
                <CheckCircle2
                  className={`h-4 w-4 shrink-0 ${c.completed ? 'text-emerald-300' : 'text-white/25'}`}
                  aria-hidden
                />
                <span className={`min-w-0 flex-1 truncate ${c.completed ? muted : 'text-white'}`}>
                  {c.course_title}
                </span>
                <span className={`shrink-0 text-xs tabular-nums ${muted}`}>
                  {c.completed ? 'Done' : c.enrolled ? `${c.completion_percentage}%` : 'Enrol'}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-white/10 px-7 py-5 lg:px-8">
        {next ? (
          <Link
            href={
              next.enrolled
                ? `/dashboard/learn/${encodeURIComponent(next.course_slug)}`
                : `/dashboard/courses/${encodeURIComponent(next.course_slug)}`
            }
            className={btn}
          >
            {next.enrolled ? 'Continue next course' : 'Enrol next course'}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        ) : null}
        <Link href={`/pathways/${encodeURIComponent(row.slug)}`} className={btnGhost}>
          Pathway overview
        </Link>
      </div>
    </article>
  );
}

export function DashboardPathwaysPageContent({ data }: { data: DashboardPathwaysPayload }) {
  const { catalog, progress } = data;
  const active = progress.filter(isPathwayActive);
  const completedCount = progress.filter((p) => p.progress_percent >= 100).length;
  const total = catalog.length;

  return (
    <main className={main}>
      <DashboardPageReady />

      <header className="mb-10">
        <p className="text-[13px] text-slate-500">Structured professional development</p>
        <h1 className="mt-2 max-w-4xl text-[2.75rem] leading-[1.05] font-semibold tracking-tight text-slate-950 sm:text-[3.25rem]">
          Learning pathways
        </h1>
        <p className="mt-4 max-w-2xl text-[16px] leading-7 text-slate-600">
          Guided course sequences in the right order — water, mould, cleaning and more. Pick a path,
          enrol each course, and track completion here without jumping around the catalogue.
        </p>
      </header>

      <section className={`${surface} mb-10 px-7 py-7`}>
        <p className={kicker}>Your pathways</p>
        <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(
            [
              [total, total === 1 ? 'Published path' : 'Published paths'],
              [active.length, active.length === 1 ? 'In progress' : 'In progress'],
              [completedCount, completedCount === 1 ? 'Completed' : 'Completed'],
              [progress.reduce((sum, p) => sum + p.courses_completed, 0), 'Courses done'],
            ] as const
          ).map(([value, label]) => (
            <div key={label} className={`${inset} rounded-xl px-3 py-4`}>
              <dt className={`text-[11px] ${muted}`}>{label}</dt>
              <dd className={`mt-2 text-[1.85rem] leading-none tabular-nums ${heading}`}>
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {active.length > 0 ? (
        <section className="mb-12" aria-labelledby="active-pathways-heading">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <h2
                id="active-pathways-heading"
                className="text-[1.4rem] font-semibold text-slate-950"
              >
                Continue your paths
              </h2>
              <p className="mt-1 text-[14px] text-slate-500">
                Next courses and progress across pathways you have already started.
              </p>
            </div>
          </div>
          <div className="grid w-full items-stretch gap-6 lg:grid-cols-2">
            {active.slice(0, 4).map((row) => (
              <ActivePathwayPanel key={row.pathway_id} row={row} />
            ))}
          </div>
        </section>
      ) : null}

      <section className="mb-12" aria-labelledby="pathway-advisor-heading">
        <div className="mb-5">
          <h2 id="pathway-advisor-heading" className="text-[1.4rem] font-semibold text-slate-950">
            Not sure where to start?
          </h2>
          <p className="mt-1 text-[14px] text-slate-500">
            Tell us the type of work you do — we will point you at a sensible path.
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_24px_64px_-40px_rgba(15,23,42,0.18)] sm:p-8 lg:p-10">
          <PathwayAdvisor />
        </div>
      </section>

      <section className="w-full" aria-labelledby="all-pathways-heading">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="all-pathways-heading" className="text-[1.4rem] font-semibold text-slate-950">
              All pathways
            </h2>
            <p className="mt-1 text-[14px] text-slate-500">
              Every published journey in the CARSI catalogue.
            </p>
          </div>
          <Link
            href="/dashboard/courses"
            className="inline-flex shrink-0 items-center gap-1.5 text-[13px] font-medium text-slate-500 transition hover:text-[#146fc2]"
          >
            Browse individual courses
            <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>

        {catalog.length > 0 ? (
          <ul className="grid w-full grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {catalog.map((pathway) => (
              <li key={pathway.id} className="min-h-[14rem]">
                <DashboardPathwayCard
                  pathway={pathway}
                  progress={progressForSlug(progress, pathway.slug)}
                />
              </li>
            ))}
          </ul>
        ) : (
          <div className={`${surface} px-8 py-14 text-center`}>
            <Compass className="mx-auto h-10 w-10 text-sky-300" aria-hidden />
            <p className={`mt-4 text-[1.15rem] ${heading}`}>Pathways coming online</p>
            <p className={`mx-auto mt-2 max-w-md text-[15px] ${muted}`}>
              Use the advisor above to choose a direction. Saved pathway cards appear here as
              courses are linked to each journey.
            </p>
            <Link href="/dashboard/courses" className={`${btn} mt-8 inline-flex`}>
              Browse course catalogue
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        )}
      </section>

      <section className={`${surface} mt-12 px-7 py-8`}>
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex gap-4">
            <span
              className={`inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${inset}`}
            >
              <Map className="h-6 w-6 text-sky-300" aria-hidden />
            </span>
            <div>
              <p className={kicker}>How pathways work</p>
              <p className={`mt-2 max-w-xl text-[14px] leading-6 ${muted}`}>
                Each pathway orders courses from fundamentals to advanced practice. Enrol course by
                course — membership includes every published course at no extra per-course charge.
                CEC approval is always course-specific; check each course for IICRC approval
                details.
              </p>
            </div>
          </div>
          <Link href="/dashboard/student" className={`${btnGhost} shrink-0 self-start`}>
            My learning
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      </section>
    </main>
  );
}
