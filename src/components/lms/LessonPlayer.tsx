'use client';

import { Download } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import type { LessonPosition } from '@/lib/lms/lesson-checkpoint';
import { findScrollRoot, scrollLessonToTop } from '@/lib/lms/lesson-scroll';

import { ChapterEngagementBanner } from '@/components/lms/ChapterEngagementBanner';
import { CourseFormattedBody } from '@/components/lms/CourseFormattedBody';
import { DriveFileViewer } from '@/components/lms/DriveFileViewer';
import { FieldLesson } from '@/components/lms/FieldLesson';
import { FlashcardDeck } from '@/components/lms/FlashcardDeck';
import { InteractiveExperiencePlayer } from '@/components/lms/interactive/InteractiveExperiencePlayer';
import { LessonMediaPanel } from '@/components/lms/LessonMediaPanel';
import { PsychrometricPractice } from '@/components/lms/PsychrometricPractice';
import { SlideDeckViewer } from '@/components/lms/SlideDeckViewer';
import { EnterpriseLessonContent } from '@/components/onboarding/EnterpriseLessonContent';
import { EnterpriseLessonHeader } from '@/components/onboarding/EnterpriseLessonHeader';
import { EnterpriseLessonSidebar } from '@/components/onboarding/EnterpriseLessonSidebar';
import { Badge } from '@/components/ui/badge';
import { dash } from '@/lib/dashboard-light-ui';
import { splitFieldLesson } from '@/lib/lms/field-lesson';
import {
  isFlashcardResource,
  isInteractiveLessonResource,
  isLessonMedia,
  isPsychrometricPractice,
  isSlidesResource,
  type LessonResource,
} from '@/lib/lms/lesson-resources';
import type { PsychrometricPracticeResource } from '@/lib/lms/psychrometric-practice';
import { sourceToStudentHtml } from '@/lib/lms/visual-course-html';
import { cn } from '@/lib/utils';

interface Lesson {
  id: string;
  title: string;
  content_type: string | null;
  content_body: string | null;
  drive_file_id: string | null;
  duration_minutes: number | null;
  is_preview: boolean;
  order_index: number;
  course_id: string;
}

interface LessonPlayerProps {
  lesson: Lesson;
  resources?: LessonResource[];
  footer?: ReactNode;
  variant?: 'default' | 'enterprise';
  moduleTitle?: string | null;
  completed?: boolean;
  lessonNumber?: number | null;
  totalLessons?: number | null;
  moduleLessonNumber?: number | null;
  moduleLessonTotal?: number | null;
  courseProgressPercent?: number | null;
  initialPosition?: LessonPosition;
  onPositionChange?: (position: LessonPosition) => void;
  /**
   * The learner is enrolled in this course (GP-627). "Preview" tells a prospective learner the
   * lesson is free to sample; once enrolled it is noise, so the badge is hidden.
   */
  enrolled?: boolean;
  onInteractivePilotComplete?: () => void;
  learnerUserId?: string;
  initialInteractiveProgress?: import('@/lib/lms/interactive-progress-store').InteractiveProgressDocument;
}

export function LessonPlayer({
  lesson,
  resources = [],
  footer,
  variant = 'default',
  moduleTitle,
  completed,
  lessonNumber,
  totalLessons,
  moduleLessonNumber,
  moduleLessonTotal,
  courseProgressPercent,
  initialPosition,
  onPositionChange,
  enrolled = false,
  onInteractivePilotComplete,
  learnerUserId,
  initialInteractiveProgress,
}: LessonPlayerProps) {
  const showPreviewBadge = lesson.is_preview && !enrolled;
  const rootRef = useRef<HTMLDivElement>(null);
  const restoresReading = initialPosition?.kind === 'reading' && initialPosition.value > 0;
  const restoresReadingRef = useRef(restoresReading);
  // GP-627: a new lesson opens at its top. A saved reading position still wins; that restore
  // runs in bindReadingPosition on the next frame.
  useLayoutEffect(() => {
    if (!restoresReadingRef.current) scrollLessonToTop(rootRef.current);
  }, [lesson.id]);
  const flashcardDecks = resources.filter(isFlashcardResource);
  const slideResources = resources.filter(isSlidesResource);
  const interactiveExperiences = resources.filter(isInteractiveLessonResource);
  const practice = resources.filter(isPsychrometricPractice);
  const lessonMedia = resources.filter(isLessonMedia);
  const mediaPanels = lessonMedia.map((media) => (
    <LessonMediaPanel
      key={`${lesson.id}-${media.video.src}`}
      media={media}
      practiceHref={interactiveExperiences.length > 0 ? '#lesson-practice' : undefined}
      practiceOptional={interactiveExperiences.every((exp) => exp.optional)}
    />
  ));
  const downloads = resources.filter(
    (r): r is { label?: string; url?: string } =>
      !isFlashcardResource(r) &&
      !isSlidesResource(r) &&
      !isInteractiveLessonResource(r) &&
      !isPsychrometricPractice(r) &&
      !isLessonMedia(r) &&
      Boolean(r.url && r.label)
  );
  const enterprise = variant === 'enterprise';
  // A lesson that carries practice uses the field layout; every other lesson is unchanged.
  const field = useMemo(
    () =>
      practice.length > 0 && lesson.content_type === 'text'
        ? splitFieldLesson(sourceToStudentHtml(lesson.content_body ?? ''))
        : null,
    [practice.length, lesson.content_type, lesson.content_body]
  );

  if (enterprise) {
    return (
      <div ref={rootRef} className="space-y-8">
        <EnterpriseLessonHeader
          title={lesson.title}
          moduleTitle={moduleTitle}
          lessonNumber={lessonNumber}
          totalLessons={totalLessons}
          moduleLessonNumber={moduleLessonNumber}
          moduleLessonTotal={moduleLessonTotal}
          durationMinutes={lesson.duration_minutes}
          completed={completed}
          isPreview={showPreviewBadge}
          courseProgressPercent={courseProgressPercent}
        />

        <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,280px)] xl:items-start">
          <div className="min-w-0 space-y-6">
            {mediaPanels}
            <div
              className={cn(
                dash.panel,
                'overflow-hidden',
                lesson.content_type === 'video' ? 'p-2 sm:p-3' : 'p-6 sm:p-8 lg:p-10'
              )}
            >
              <PositionedContent lesson={lesson} enterprise initialPosition={initialPosition} onPositionChange={onPositionChange} />
            </div>
            {slideResources.map((slidesResource, i) => (
              <SlideDeckViewer
                key={`slides-${i}`}
                label={slidesResource.label}
                decks={slidesResource.decks}
                enterprise
              />
            ))}
            {flashcardDecks.map((deck, i) => (
              <FlashcardDeck
                key={`flashcards-${i}`}
                label={deck.label}
                cards={deck.cards}
                enterprise
              />
            ))}
            {lessonMedia.length > 0 ? <div id="lesson-practice" className="scroll-mt-6" /> : null}
            {interactiveExperiences.map((exp, i) => (
              <InteractiveExperiencePlayer
                key={`interactive-${i}`}
                label={exp.label}
                experience={exp.experience}
                progressKey={lesson.id}
                syncLessonId={lesson.id}
                learnerUserId={learnerUserId}
                initialServerProgress={initialInteractiveProgress}
                enterprise
                lessonCompleted={completed}
                optional={exp.optional}
                onAllComplete={onInteractivePilotComplete}
              />
            ))}
            <PracticePanels practice={practice} />
            {downloads.length > 0 ? <DownloadsPanel downloads={downloads} enterprise /> : null}
          </div>
          <aside className="xl:sticky xl:top-6">
            <EnterpriseLessonSidebar
              contentBody={lesson.content_body}
              contentType={lesson.content_type}
            />
          </aside>
        </div>

        {footer}
      </div>
    );
  }

  return (
    <div ref={rootRef} className="space-y-4">
      {lessonNumber && totalLessons ? (
        <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
          Lesson {lessonNumber} of {totalLessons}
        </p>
      ) : null}
      <div className={cn('flex items-start gap-3', field && 'justify-end')}>
        {field ? null : (
          <h1 className="flex-1 text-2xl font-bold text-slate-900">{lesson.title}</h1>
        )}
        <div className="flex shrink-0 gap-2">
          {showPreviewBadge && (
            <Badge variant="outline" className="border-slate-300 text-slate-600">
              Preview
            </Badge>
          )}
          {lesson.duration_minutes ? (
            <span className="text-sm text-slate-500">{lesson.duration_minutes} min</span>
          ) : null}
        </div>
      </div>

      {enrolled ? (
        <ChapterEngagementBanner resources={resources} lessonTitle={lesson.title} />
      ) : null}

      {mediaPanels}

      <PositionedContent lesson={lesson} initialPosition={initialPosition} onPositionChange={onPositionChange}>
        {field ? <FieldLesson title={lesson.title} sections={field} practice={practice} /> : null}
      </PositionedContent>
      {field ? null : <PracticePanels practice={practice} />}

      {slideResources.map((slidesResource, i) => (
        <SlideDeckViewer
          key={`slides-${i}`}
          label={slidesResource.label}
          decks={slidesResource.decks}
        />
      ))}
      {flashcardDecks.map((deck, i) => (
        <FlashcardDeck key={`flashcards-${i}`} label={deck.label} cards={deck.cards} />
      ))}
      {lessonMedia.length > 0 ? <div id="lesson-practice" className="scroll-mt-6" /> : null}
      {interactiveExperiences.map((exp, i) => (
        <InteractiveExperiencePlayer
          key={`interactive-${i}`}
          label={exp.label}
          experience={exp.experience}
          progressKey={lesson.id}
          syncLessonId={lesson.id}
          learnerUserId={learnerUserId}
          initialServerProgress={initialInteractiveProgress}
          lessonCompleted={completed}
          optional={exp.optional}
          onAllComplete={onInteractivePilotComplete}
        />
      ))}
      {downloads.length > 0 ? <DownloadsPanel downloads={downloads} /> : null}
      {footer}
    </div>
  );
}

export function bindReadingPosition(element: HTMLElement, initialValue: number, onPosition: (value: number) => void) {
  const scrollRoot = findScrollRoot(element);
  const target = scrollRoot ?? window;
  const geometry = () => {
    const viewportTop = scrollRoot ? scrollRoot.getBoundingClientRect().top + scrollRoot.clientTop : 0;
    return {
      top: element.getBoundingClientRect().top - viewportTop,
      range: Math.max(0, element.offsetHeight - (scrollRoot?.clientHeight ?? window.innerHeight)),
      offset: scrollRoot?.scrollTop ?? window.scrollY,
    };
  };
  let restoring = true;
  let releaseFrame: number | null = null;
  const frame = requestAnimationFrame(() => {
    if (initialValue > 0) {
      const { top, range, offset } = geometry();
      target.scrollTo({ top: offset + top + (initialValue / 10000) * range, behavior: 'instant' });
    }
    releaseFrame = requestAnimationFrame(() => { restoring = false; });
  });
  const scroll = () => {
    if (restoring) return;
    const { top, range } = geometry();
    onPosition(Math.round(Math.max(0, Math.min(1, range > 0 ? -top / range : 0)) * 10000));
  };
  target.addEventListener('scroll', scroll, { passive: true });
  return () => {
    cancelAnimationFrame(frame);
    if (releaseFrame !== null) cancelAnimationFrame(releaseFrame);
    target.removeEventListener('scroll', scroll);
  };
}

function PositionedContent({ lesson, enterprise, initialPosition, onPositionChange, children }: {
  lesson: Lesson; enterprise?: boolean; children?: ReactNode; initialPosition?: LessonPosition;
  onPositionChange?: (position: LessonPosition) => void;
}) {
  const body = useRef<HTMLDivElement>(null);
  const initial = useRef(initialPosition);
  const videoRestored = useRef(false);
  const update = useRef(onPositionChange);
  useEffect(() => { update.current = onPositionChange; }, [onPositionChange]);
  useEffect(() => {
    if (lesson.content_type !== 'text' || !body.current) return;
    return bindReadingPosition(body.current, initial.current?.kind === 'reading' ? initial.current.value : 0,
      (value) => update.current?.({ kind: 'reading', value }));
  }, [lesson.id, lesson.content_type]);
  const embedded = /(?:youtube(?:-nocookie)?\.com|youtu\.be|vimeo\.com)/i.test(lesson.content_body ?? '');
  if (lesson.content_type === 'video' && !embedded) return (
    <div className="aspect-video w-full overflow-hidden rounded-lg bg-black">
      <video controls className="h-full w-full" src={lesson.content_body ?? undefined}
        onLoadedMetadata={(event) => {
          if (initial.current?.kind === 'video') event.currentTarget.currentTime = Math.min(event.currentTarget.duration || 0, initial.current.value / 1000);
          videoRestored.current = true;
        }}
        onTimeUpdate={(event) => { if (videoRestored.current) update.current?.({ kind: 'video', value: Math.min(86400000, Math.round(event.currentTarget.currentTime * 1000)) }); }}>
        Your browser does not support video playback.
      </video>
    </div>
  );
  return <div ref={body} data-testid="lesson-content" className="rounded-lg">{children ?? (enterprise ? <EnterpriseLessonContent lesson={lesson} /> : renderDefaultContent(lesson))}</div>;
}

function renderDefaultContent(lesson: Lesson) {
  switch (lesson.content_type) {
    case 'video': {
      const src = lesson.content_body?.trim() ?? '';
      if (!src) return <p className="text-slate-500">No video URL configured.</p>;
      return (
        <div className="aspect-video w-full overflow-hidden rounded-lg bg-black">
          <video controls className="h-full w-full" src={src}>
            Your browser does not support video playback.
          </video>
        </div>
      );
    }
    case 'pdf':
      return (
        <iframe
          src={lesson.content_body ?? undefined}
          className="h-[min(70vh,700px)] w-full rounded-lg border border-slate-200"
          title="PDF viewer"
        />
      );
    case 'drive_file':
      if (!lesson.drive_file_id) return <p className="text-slate-500">No file attached.</p>;
      return <DriveFileViewer driveFileId={lesson.drive_file_id} />;
    default:
      return <CourseFormattedBody text={lesson.content_body} tone="light" layout="article" />;
  }
}

/** Practice for a lesson that is not shown in the field layout, so it is never silently lost. */
function PracticePanels({ practice }: { practice: PsychrometricPracticeResource[] }) {
  return practice.map((resource) => (
    <section key={resource.label} className="@container rounded-xl bg-[#041426] p-5 sm:p-8">
      <h2 className="mb-2 text-xl font-semibold text-white">{resource.label}</h2>
      <PsychrometricPractice resource={resource} />
    </section>
  ));
}

function DownloadsPanel({
  downloads,
  enterprise,
}: {
  downloads: { label?: string; url?: string }[];
  enterprise?: boolean;
}) {
  return (
    <div
      className={cn(
        'rounded-xl border p-5',
        enterprise ? 'border-slate-200 bg-white shadow-sm' : 'border-[#2490ed]/20 bg-[#eef7ff]'
      )}
    >
      <p className="mb-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
        Downloads & resources
      </p>
      <ul className="space-y-2">
        {downloads.map((r, i) => (
          <li key={`${r.url}-${i}`}>
            <Link
              href={r.url!}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg border border-transparent px-2 py-1.5 text-sm text-[#146fc2] transition hover:border-slate-200 hover:bg-slate-50"
            >
              <Download className="h-4 w-4 shrink-0 opacity-80" />
              {r.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
