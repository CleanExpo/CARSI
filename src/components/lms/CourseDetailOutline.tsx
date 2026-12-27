'use client';

import { Check, ChevronRight, Circle } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { apiClient } from '@/lib/api/client';
import { courseDetail } from '@/lib/lms/dashboard-course-detail-ui';
import { cn } from '@/lib/utils';

type SyllabusLesson = { id: string; title: string };
type SyllabusModule = { id: string; title: string; lessons: SyllabusLesson[] };

type LiveLesson = { id: string; title: string; completed: boolean };
type LiveModule = { id: string; title: string; lessons: LiveLesson[] };

export function prepareCourseOutline(rows: readonly SyllabusModule[], hasProgress: boolean) {
  const firstIncomplete = hasProgress
    ? rows
        .flatMap((mod) => mod.lessons)
        .findIndex((lesson) => !('completed' in lesson && lesson.completed))
    : -1;
  let offset = 0;
  return rows.map((mod) => {
    const moduleOffset = offset;
    offset += mod.lessons.length;
    return {
      ...mod,
      lessons: mod.lessons.map((lesson, index) => {
        const ordinal = moduleOffset + index;
        const completed = 'completed' in lesson && lesson.completed === true;
        const mark = completed ? 'done' : ordinal === firstIncomplete ? 'current' : 'upcoming';
        return { ...lesson, number: ordinal + 1, mark };
      }),
    };
  });
}

export function CourseDetailOutline({
  slug,
  syllabus,
  enrolled = false,
}: {
  slug: string;
  syllabus: SyllabusModule[];
  enrolled?: boolean;
}) {
  const [modules, setModules] = useState<LiveModule[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    void apiClient
      .get<{ modules: LiveModule[] }>(`/api/lms/courses/${encodeURIComponent(slug)}/curriculum`)
      .then((data) => {
        if (!cancelled && Array.isArray(data.modules)) setModules(data.modules);
      })
      .catch(() => {
        if (!cancelled) setModules(null);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const rows = modules ?? syllabus;
  if (rows.length === 0) return null;

  const outline = prepareCourseOutline(rows, modules !== null);
  const learnRoot = `/dashboard/learn/${encodeURIComponent(slug)}`;

  return (
    <section className="w-full">
      <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.16em] text-[#146fc2] uppercase">
            Curriculum
          </p>
          <h2 className={courseDetail.sectionTitle}>Course content</h2>
        </div>
        <p className="text-sm text-slate-500">
          {outline.length} modules · {outline.reduce((n, m) => n + m.lessons.length, 0)} lessons
        </p>
      </div>

      <ol className="grid w-full gap-4">
        {outline.map((mod, mi) => {
          const doneInMod = mod.lessons.filter((l) => l.mark === 'done').length;
          return (
            <li key={mod.id} className={courseDetail.moduleCard}>
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-white/80 px-4 py-4 sm:px-5">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold tracking-[0.14em] text-slate-400 uppercase">
                    Module {mi + 1}
                  </p>
                  <p className="mt-1 text-base leading-snug font-semibold text-slate-900">
                    {mod.title}
                  </p>
                </div>
                <span className="shrink-0 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 tabular-nums">
                  {doneInMod}/{mod.lessons.length}
                </span>
              </div>
              <ol className="divide-y divide-slate-100">
                {mod.lessons.map((lesson) => {
                  const { mark, number: lessonNumber } = lesson;
                  const href = enrolled
                    ? `${learnRoot}?lesson=${encodeURIComponent(lesson.id)}`
                    : undefined;
                  const inner = (
                    <>
                      <span className="mt-0.5 shrink-0" aria-hidden>
                        {mark === 'done' ? (
                          <Check className="h-4 w-4 text-emerald-600" />
                        ) : mark === 'current' ? (
                          <ChevronRight className="h-4 w-4 text-[#146fc2]" />
                        ) : (
                          <Circle className="h-3.5 w-3.5 text-slate-300" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span
                          className={cn(
                            'block leading-snug text-pretty',
                            mark === 'current' ? 'font-medium text-slate-900' : 'text-slate-700'
                          )}
                        >
                          <span className="sr-only">Lesson {lessonNumber}: </span>
                          {lesson.title}
                          {mark === 'done' ? <span className="sr-only"> (completed)</span> : null}
                        </span>
                        <span className="mt-0.5 block text-[11px] text-slate-400">
                          Lesson {lessonNumber}
                        </span>
                      </span>
                    </>
                  );
                  return (
                    <li key={lesson.id}>
                      {href ? (
                        <Link
                          href={href}
                          className={cn(
                            courseDetail.lessonRow,
                            'transition hover:bg-sky-50/60',
                            mark === 'current' && 'bg-sky-50/40'
                          )}
                        >
                          {inner}
                        </Link>
                      ) : (
                        <div className={courseDetail.lessonRow}>{inner}</div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
