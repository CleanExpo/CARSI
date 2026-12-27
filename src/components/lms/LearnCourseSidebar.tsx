'use client';

import { LearnerCourseOutline } from '@/components/lms/LearnerCourseOutline';
import { LearnerCourseProgress } from '@/components/lms/LearnerCourseProgress';
import { LearnerLearningJourneyPanel } from '@/components/lms/LearnerLearningJourneyPanel';
import { learnWs } from '@/lib/lms/learn-workspace-ui';
import { cn } from '@/lib/utils';

type OutlineModule = {
  id: string;
  title: string;
  lessons: Array<{
    id: string;
    title: string;
    completed: boolean;
    content_type?: string;
  }>;
};

export function LearnCourseSidebar({
  modules,
  activeLessonId,
  onSelectLesson,
  onSelectModule,
  courseSlug,
  progress,
}: {
  modules: OutlineModule[];
  activeLessonId: string | null;
  onSelectLesson: (lessonId: string) => void;
  onSelectModule: (moduleId: string) => void;
  courseSlug: string;
  progress: { percent: number; done: number; total: number };
}) {
  return (
    <aside className={cn(learnWs.sidebarSticky, 'hidden xl:flex')} aria-label="Course navigation">
      <div className={learnWs.sidebar}>
        <div className={learnWs.sidebarHeader}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className={learnWs.eyebrow}>Course outline</p>
              <p className="mt-0.5 text-xs text-slate-500">
                {progress.done} of {progress.total} lessons complete
              </p>
            </div>
            <LearnerCourseProgress variant="ring" percent={progress.percent} done={progress.done} total={progress.total} />
          </div>
        </div>
        <div className={learnWs.sidebarScroll}>
          <LearnerCourseOutline
            layout="embedded"
            modules={modules}
            activeLessonId={activeLessonId}
            onSelectLesson={onSelectLesson}
            onSelectModule={onSelectModule}
          />
        </div>
      </div>
      <LearnerLearningJourneyPanel
        courseSlug={courseSlug}
        variant="sidebar"
        className="shrink-0"
      />
    </aside>
  );
}