'use client';

import { BookOpen, Check, ChevronRight, Layers } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { learnWs } from '@/lib/lms/learn-workspace-ui';
import { cn } from '@/lib/utils';

export interface LearnModuleOverviewLesson {
  id: string;
  title: string;
  order_index: number;
  completed: boolean;
}

export interface LearnModuleOverviewModule {
  id: string;
  title: string;
  order_index: number;
  lessons: LearnModuleOverviewLesson[];
}

type Props = {
  courseTitle: string;
  module: LearnModuleOverviewModule;
  moduleNumber: number;
  totalModules: number;
  onSelectLesson: (lessonId: string) => void;
};

export function LearnModuleOverview({
  courseTitle,
  module,
  moduleNumber,
  totalModules,
  onSelectLesson,
}: Props) {
  const total = module.lessons.length;
  const done = module.lessons.filter((l) => l.completed).length;
  const firstIncomplete = module.lessons.find((l) => !l.completed);
  const ctaTarget = firstIncomplete ?? module.lessons[0];
  const modulePct = total > 0 ? Math.round((done / total) * 100) : 0;

  return (
    <div className="w-full space-y-6">
      <nav
        className="flex flex-wrap items-center gap-2 text-xs text-slate-500"
        aria-label="Breadcrumb"
      >
        <span className="truncate">{courseTitle}</span>
        <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-50" aria-hidden />
        <span className="font-medium text-slate-700">
          Module {moduleNumber} of {totalModules}
        </span>
      </nav>

      <header
        className={cn(
          learnWs.lessonCard,
          'relative border-sky-100/80 bg-gradient-to-br from-sky-50/90 via-white to-indigo-50/20 p-8 sm:p-11 lg:p-14'
        )}
      >
        <div aria-hidden className={learnWs.lessonCardAccent} />
        <div className="relative flex w-full flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 flex-1 space-y-4">
            <div className="inline-flex w-fit items-center gap-2 rounded-full border border-sky-200/80 bg-white px-3 py-1 text-[11px] font-semibold tracking-wider text-[#146fc2] uppercase shadow-sm">
              <Layers className="h-3.5 w-3.5" aria-hidden />
              Module overview
            </div>
            <h1 className="text-3xl font-semibold tracking-tight text-balance text-slate-900 sm:text-4xl">
              {module.title}
            </h1>
            <p className="max-w-3xl text-base leading-relaxed text-slate-600">
              Review what this module covers, then work through each lesson in order. Progress saves
              automatically as you complete items.
            </p>
            <div className="max-w-xl">
              <div className="mb-1.5 flex justify-between text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
                <span>Module completion</span>
                <span className="text-slate-600 tabular-nums">
                  {done}/{total} lessons
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-200/80">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#2490ed] to-emerald-400 transition-[width] duration-500"
                  style={{ width: `${modulePct}%` }}
                />
              </div>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-3">
            <Stat label="Lessons" value={String(total)} />
            <Stat label="Completed" value={`${done}/${total}`} accent />
          </div>
        </div>
        {ctaTarget ? (
          <div className="relative mt-8 border-t border-slate-200/80 pt-6">
            <Button
              type="button"
              size="lg"
              className="rounded-full bg-[#146fc2] px-8 text-white shadow-sm hover:bg-[#0f5fa8]"
              onClick={() => onSelectLesson(ctaTarget.id)}
            >
              {firstIncomplete ? 'Continue to next lesson' : 'Review first lesson'}
            </Button>
          </div>
        ) : null}
      </header>

      <section className={cn(learnWs.lessonCard, 'relative w-full p-6 sm:p-10 lg:p-12')}>
        <div aria-hidden className={learnWs.lessonCardAccent} />
        <div className="relative flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-slate-900">
            <BookOpen className="h-5 w-5 text-[#146fc2]" aria-hidden />
            <h2 className="text-xl font-semibold">Lessons in this module</h2>
          </div>
          <p className="text-sm text-slate-500">Select any lesson to open the reader.</p>
        </div>
        <ul className="relative mt-8 grid w-full gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {module.lessons.map((les, i) => (
            <li key={les.id} className="min-w-0">
              <button
                type="button"
                onClick={() => onSelectLesson(les.id)}
                className="group flex h-full w-full flex-col rounded-2xl border border-slate-200/90 bg-gradient-to-b from-white to-slate-50/80 p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-sky-200 hover:shadow-md"
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 font-mono text-sm font-semibold text-[#146fc2] ring-1 ring-sky-100">
                    {i + 1}
                  </span>
                  {les.completed ? (
                    <Check className="h-5 w-5 text-emerald-600" aria-label="Completed" />
                  ) : (
                    <ChevronRight
                      className="h-5 w-5 text-slate-300 transition group-hover:text-[#146fc2]"
                      aria-hidden
                    />
                  )}
                </div>
                <span className="leading-snug font-medium text-slate-900">{les.title}</span>
                <span className="mt-2 text-xs text-slate-400">Lesson {i + 1}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="min-w-[7rem] rounded-2xl border border-slate-200/80 bg-white px-5 py-3.5 shadow-sm">
      <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">{label}</p>
      <p
        className={cn(
          'mt-1 font-mono text-2xl font-semibold tabular-nums',
          accent ? 'text-emerald-600' : 'text-slate-900'
        )}
      >
        {value}
      </p>
    </div>
  );
}
