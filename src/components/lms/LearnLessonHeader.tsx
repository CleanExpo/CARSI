'use client';

import { BookOpen, ChevronRight, Clock } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { learnWs } from '@/lib/lms/learn-workspace-ui';

export function LearnLessonHeader({
  title,
  moduleTitle,
  moduleNumber,
  lessonNumber,
  totalLessons,
  moduleLessonNumber,
  moduleLessonTotal,
  moduleLessonsCompleted,
  durationMinutes,
  contentType,
  completed,
  showPreview,
}: {
  title: string;
  moduleTitle?: string | null;
  moduleNumber?: number | null;
  lessonNumber?: number | null;
  totalLessons?: number | null;
  moduleLessonNumber?: number | null;
  moduleLessonTotal?: number | null;
  moduleLessonsCompleted?: number | null;
  durationMinutes?: number | null;
  contentType?: string | null;
  completed?: boolean;
  showPreview?: boolean;
}) {
  const typeLabel =
    contentType === 'quiz'
      ? 'Assessment'
      : contentType === 'video'
        ? 'Video'
        : contentType === 'pdf' || contentType === 'text'
          ? 'Reading'
          : null;

  const modulePct =
    moduleLessonTotal && moduleLessonsCompleted != null
      ? Math.round((moduleLessonsCompleted / moduleLessonTotal) * 100)
      : null;

  return (
    <header className={learnWs.lessonHeader}>
      <div aria-hidden className={learnWs.lessonCardAccent} />
      {moduleTitle && moduleNumber ? (
        <nav
          className="mb-4 flex flex-wrap items-center gap-2 text-xs text-slate-500"
          aria-label="Lesson location"
        >
          <span className="rounded-lg bg-white px-2.5 py-1 font-semibold text-[#146fc2] shadow-sm ring-1 ring-slate-200/80">
            Module {moduleNumber}
          </span>
          <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-35" aria-hidden />
          <span className="min-w-0 text-sm font-medium text-slate-700">{moduleTitle}</span>
          {moduleLessonTotal && moduleLessonNumber ? (
            <span className="ml-auto text-xs text-slate-400 tabular-nums">
              Lesson {moduleLessonNumber} of {moduleLessonTotal} in module
            </span>
          ) : null}
        </nav>
      ) : null}

      {modulePct !== null ? (
        <div className="mb-5">
          <div className="mb-1.5 flex justify-between text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
            <span>Module progress</span>
            <span className="text-slate-500 tabular-nums">{modulePct}%</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-slate-200/80">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#2490ed] to-sky-400 transition-[width] duration-500"
              style={{ width: `${Math.min(100, modulePct)}%` }}
              role="presentation"
            />
          </div>
        </div>
      ) : null}

      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 flex-1 space-y-2.5">
          {lessonNumber && totalLessons ? (
            <p className={learnWs.eyebrow}>
              Lesson {lessonNumber} of {totalLessons}
              {completed ? <span className="sr-only"> (completed)</span> : null}
            </p>
          ) : null}
          <h1 className="text-2xl font-semibold tracking-tight text-balance text-slate-900 sm:text-3xl lg:text-[2rem] lg:leading-tight">
            {title}
          </h1>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2 lg:justify-end">
          {showPreview ? (
            <Badge variant="outline" className="border-slate-300 bg-white text-slate-600">
              Preview
            </Badge>
          ) : null}
          {typeLabel ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 shadow-sm">
              <BookOpen className="h-3.5 w-3.5 text-[#146fc2]" aria-hidden />
              {typeLabel}
            </span>
          ) : null}
          {durationMinutes ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100/90 px-3 py-1.5 text-xs font-medium text-slate-600">
              <Clock className="h-3.5 w-3.5" aria-hidden />
              {durationMinutes} min
            </span>
          ) : null}
          {completed ? (
            <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-800 ring-1 ring-emerald-200/80">
              Completed
            </span>
          ) : null}
        </div>
      </div>
    </header>
  );
}
