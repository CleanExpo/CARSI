'use client';

import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Circle,
  ClipboardList,
  Layers,
  List,
  PlayCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { outlineLessonLabel } from '@/lib/learner-outline-label';
import { learnWs, learnWsNav } from '@/lib/lms/learn-workspace-ui';
import { cn } from '@/lib/utils';

type OutlineLesson = {
  id: string;
  title: string;
  completed: boolean;
  content_type?: string;
};
type OutlineModule = { id: string; title: string; lessons: OutlineLesson[] };

function lessonTypeIcon(contentType?: string) {
  switch (contentType) {
    case 'quiz':
      return ClipboardList;
    case 'video':
      return PlayCircle;
    default:
      return BookOpen;
  }
}

function lessonTypeLabel(contentType?: string): string {
  switch (contentType) {
    case 'quiz':
      return 'Assessment';
    case 'video':
      return 'Video';
    case 'pdf':
      return 'Reading';
    case 'text':
      return 'Reading';
    default:
      return 'Lesson';
  }
}

export function LearnerCourseOutline({
  modules,
  activeLessonId,
  onSelectLesson,
  onSelectModule,
  layout = 'standalone',
  progress,
}: {
  modules: OutlineModule[];
  activeLessonId: string | null;
  onSelectLesson: (lessonId: string) => void;
  onSelectModule?: (moduleId: string) => void;
  /** Embedded inside LearnCourseSidebar (desktop). Standalone adds mobile sheet + progress. */
  layout?: 'standalone' | 'embedded';
  progress?: { percent: number; done: number; total: number };
}) {
  const totalLessons = modules.reduce((n, m) => n + m.lessons.length, 0);
  const doneLessons = modules.reduce((n, m) => n + m.lessons.filter((l) => l.completed).length, 0);

  const activeModuleId = useMemo(() => {
    for (const mod of modules) {
      if (mod.lessons.some((l) => l.id === activeLessonId)) return mod.id;
    }
    return modules[0]?.id ?? null;
  }, [modules, activeLessonId]);

  const [openModules, setOpenModules] = useState<Set<string>>(() => new Set());
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!activeModuleId) return;
    setOpenModules((prev) => {
      if (prev.has(activeModuleId)) return prev;
      const next = new Set(prev);
      next.add(activeModuleId);
      return next;
    });
  }, [activeModuleId]);

  const toggleModule = (moduleId: string) => {
    setOpenModules((prev) => {
      const next = new Set(prev);
      if (next.has(moduleId)) next.delete(moduleId);
      else next.add(moduleId);
      return next;
    });
  };

  const list = (
    <OutlineModuleList
      modules={modules}
      activeLessonId={activeLessonId}
      openModules={openModules}
      onToggleModule={toggleModule}
      onSelectLesson={(id) => {
        onSelectLesson(id);
        setMobileOpen(false);
      }}
      onSelectModule={onSelectModule}
    />
  );

  if (layout === 'embedded') {
    return list;
  }

  const progressMeta = progress ?? { percent: 0, done: doneLessons, total: totalLessons };

  return (
    <>
      <div className="xl:hidden">
        <div className={cn(learnWs.mobileBar, 'lesson-footer-nav pb-[max(0.625rem,env(safe-area-inset-bottom))]')}>
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button
                type="button"
                variant="outline"
                className="h-10 flex-1 gap-2 rounded-full border-slate-200 bg-white text-slate-800"
              >
                <List className="h-4 w-4" aria-hidden />
                Outline
                <span className="text-xs font-normal text-slate-500 tabular-nums">
                  {progressMeta.done}/{progressMeta.total}
                </span>
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="flex w-[min(100vw,20rem)] flex-col gap-0 p-0">
              <SheetHeader className="border-b border-slate-100 px-5 py-4 text-left">
                <SheetTitle className="text-base font-semibold text-slate-900">Course outline</SheetTitle>
                <p className="text-xs text-slate-500">
                  {progressMeta.done} of {progressMeta.total} lessons complete
                </p>
              </SheetHeader>
              <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">{list}</div>
              <SheetClose className="sr-only">Close outline</SheetClose>
            </SheetContent>
          </Sheet>
        </div>
      </div>

    </>
  );
}

function OutlineModuleList({
  modules,
  activeLessonId,
  openModules,
  onToggleModule,
  onSelectLesson,
  onSelectModule,
}: {
  modules: OutlineModule[];
  activeLessonId: string | null;
  openModules: Set<string>;
  onToggleModule: (id: string) => void;
  onSelectLesson: (id: string) => void;
  onSelectModule?: (moduleId: string) => void;
}) {
  return (
    <nav aria-label="Course outline" className="space-y-1">
      {modules.map((mod, mi) => {
        const modDone = mod.lessons.length > 0 && mod.lessons.every((l) => l.completed);
        const modActive = mod.lessons.some((l) => l.id === activeLessonId);
        const modDoneCount = mod.lessons.filter((l) => l.completed).length;
        const expanded = openModules.has(mod.id);

        return (
          <div key={mod.id} className="rounded-xl border border-transparent transition-colors">
            <div
              className={cn(
                'flex items-start gap-0.5 rounded-xl px-1 py-0.5',
                modActive && 'bg-slate-50/90'
              )}
            >
              <button
                type="button"
                onClick={() => onToggleModule(mod.id)}
                aria-expanded={expanded}
                aria-controls={`outline-mod-${mod.id}`}
                className={learnWsNav.toggle}
              >
                <ChevronDown
                  className={cn('h-4 w-4 transition-transform duration-200', !expanded && '-rotate-90')}
                  aria-hidden
                />
                <span className="sr-only">{expanded ? 'Collapse' : 'Expand'} module {mi + 1}</span>
              </button>
              {onSelectModule ? (
                <button
                  type="button"
                  onClick={() => onSelectModule(mod.id)}
                  className={cn(learnWsNav.moduleBtn, modActive && learnWsNav.moduleBtnActive, 'flex-1')}
                >
                  <ModuleHeading
                    index={mi}
                    title={mod.title}
                    done={modDone}
                    active={modActive}
                    doneCount={modDoneCount}
                    totalCount={mod.lessons.length}
                  />
                </button>
              ) : (
                <div className={cn(learnWsNav.moduleBtn, 'flex-1 cursor-default')}>
                  <ModuleHeading
                    index={mi}
                    title={mod.title}
                    done={modDone}
                    active={modActive}
                    doneCount={modDoneCount}
                    totalCount={mod.lessons.length}
                  />
                </div>
              )}
            </div>
            <ul
              id={`outline-mod-${mod.id}`}
              className={cn(
                'ml-3 space-y-0.5 border-l border-slate-200/90 pl-2.5 transition-all duration-200',
                expanded ? 'mb-2 max-h-[2000px] opacity-100 py-1' : 'max-h-0 overflow-hidden opacity-0 py-0'
              )}
            >
              {mod.lessons.map((les) => {
                const active = les.id === activeLessonId;
                const TypeIcon = lessonTypeIcon(les.content_type);
                const typeLabel = lessonTypeLabel(les.content_type);
                return (
                  <li key={les.id}>
                    <button
                      type="button"
                      onClick={() => onSelectLesson(les.id)}
                      aria-current={active ? 'location' : undefined}
                      className={cn(
                        learnWsNav.lessonBtn,
                        active ? learnWsNav.lessonBtnActive : learnWsNav.lessonBtnIdle
                      )}
                    >
                      <span className="mt-0.5 shrink-0" aria-hidden>
                        {les.completed ? (
                          <Check className="h-4 w-4 text-emerald-600" />
                        ) : active ? (
                          <ChevronRight className="h-4 w-4 text-[#146fc2]" />
                        ) : (
                          <Circle className="h-3.5 w-3.5 text-slate-300" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1 text-pretty">
                        <span className="block">{outlineLessonLabel(les.title, mod.title)}</span>
                        <span className="mt-0.5 flex items-center gap-1 text-[10px] font-medium tracking-wide text-slate-400 uppercase">
                          <TypeIcon className="h-3 w-3" aria-hidden />
                          {typeLabel}
                        </span>
                        {les.completed ? <span className="sr-only"> (completed)</span> : null}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

function ModuleHeading({
  index,
  title,
  done,
  active,
  doneCount,
  totalCount,
}: {
  index: number;
  title: string;
  done: boolean;
  active: boolean;
  doneCount: number;
  totalCount: number;
}) {
  return (
    <span className="flex min-w-0 flex-1 items-start gap-2">
      <span
        className={cn(
          'mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[10px] font-bold',
          done
            ? 'bg-emerald-50 text-emerald-700'
            : active
              ? 'bg-sky-100 text-[#146fc2]'
              : 'bg-slate-100 text-slate-500'
        )}
        aria-hidden
      >
        <Layers className="h-3 w-3" />
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            'block text-[13px] font-semibold leading-snug text-pretty',
            done ? 'text-slate-500' : 'text-slate-900'
          )}
        >
          <span className="sr-only">Module {index + 1}: </span>
          M{index + 1}: {title}
          {done ? <span className="sr-only"> (completed)</span> : null}
        </span>
        <span className="mt-0.5 block text-[11px] text-slate-400 tabular-nums">
          {doneCount}/{totalCount} lessons
        </span>
      </span>
    </span>
  );
}