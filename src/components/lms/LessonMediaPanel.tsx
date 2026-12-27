'use client';

import { ArrowDown, Headphones, PlayCircle } from 'lucide-react';
import { useId, useRef, useState, type KeyboardEvent } from 'react';

import {
  activeParagraphIndex,
  formatMediaTime,
  type LessonMediaResource,
} from '@/lib/lms/lesson-media';
import { cn } from '@/lib/utils';

const SPEEDS = [0.8, 1, 1.25, 1.5] as const;

type Mode = 'watch' | 'listen';

interface LessonMediaPanelProps {
  media: LessonMediaResource;
  /** In-page link to the lesson's job scenario, when it has one. */
  practiceHref?: string;
  practiceOptional?: boolean;
}

/** Watch or listen to a lesson, for learners who would rather not read it. */
export function LessonMediaPanel({
  media,
  practiceHref,
  practiceOptional = false,
}: LessonMediaPanelProps) {
  const [mode, setMode] = useState<Mode>('watch');
  const [videoFailed, setVideoFailed] = useState(false);
  const id = useId();
  const tabs = useRef<Record<Mode, HTMLButtonElement | null>>({ watch: null, listen: null });

  const onTabKey = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const next: Mode = mode === 'watch' ? 'listen' : 'watch';
    setMode(next);
    tabs.current[next]?.focus();
  };

  const tab = (value: Mode, label: string, seconds: number, Icon: typeof PlayCircle) => (
    <button
      ref={(el) => {
        tabs.current[value] = el;
      }}
      type="button"
      role="tab"
      id={`${id}-${value}-tab`}
      aria-selected={mode === value}
      aria-controls={`${id}-${value}`}
      tabIndex={mode === value ? 0 : -1}
      onClick={() => setMode(value)}
      onKeyDown={onTabKey}
      className={cn(
        'inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition focus-visible:ring-2 focus-visible:ring-[#146fc2] focus-visible:outline-none sm:flex-none',
        mode === value ? 'bg-[#146fc2] text-white' : 'text-slate-700 hover:bg-slate-100'
      )}
    >
      <Icon className="h-5 w-5 shrink-0" aria-hidden />
      {label}
      <span className={cn('font-normal', mode === value ? 'text-white/90' : 'text-slate-600')}>
        {formatMediaTime(seconds)}
      </span>
    </button>
  );

  return (
    <section
      aria-label={media.label}
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-3">
        <div
          role="tablist"
          aria-label="Choose how to take this lesson"
          className="flex w-full gap-1 sm:w-auto"
        >
          {tab('watch', 'Watch', media.video.durationSeconds, PlayCircle)}
          {tab('listen', 'Listen', media.audio.durationSeconds, Headphones)}
        </div>
        {practiceHref ? (
          <a
            href={practiceHref}
            className="inline-flex min-h-11 items-center gap-1.5 px-2 text-sm font-semibold text-[#146fc2] hover:underline"
          >
            {practiceOptional ? 'Try it on a job (optional)' : 'Go to the job practice'}
            <ArrowDown className="h-4 w-4" aria-hidden />
          </a>
        ) : null}
      </div>

      <div
        role="tabpanel"
        id={`${id}-watch`}
        aria-labelledby={`${id}-watch-tab`}
        hidden={mode !== 'watch'}
      >
        {mode === 'watch' ? (
          <>
            <video
              controls
              playsInline
              preload="none"
              poster={media.video.poster}
              src={media.video.src}
              onError={() => setVideoFailed(true)}
              onLoadedMetadata={() => setVideoFailed(false)}
              className="aspect-video w-full bg-black"
            >
              <track
                default
                kind="captions"
                srcLang="en-AU"
                label="English"
                src={media.video.captions}
              />
            </video>
            {videoFailed ? (
              <p role="alert" className="px-4 pt-3 text-sm font-medium text-amber-900">
                The video did not load. Try again, or use Listen or the lesson text.
              </p>
            ) : null}
            <p className="px-4 py-3 text-sm text-slate-600">
              AI illustrations, not site photos. Computer-generated voice.
            </p>
          </>
        ) : null}
      </div>
      <div
        role="tabpanel"
        id={`${id}-listen`}
        aria-labelledby={`${id}-listen-tab`}
        hidden={mode !== 'listen'}
      >
        {mode === 'listen' ? <ListenView media={media} /> : null}
      </div>
    </section>
  );
}

function ListenView({ media }: { media: LessonMediaResource }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [active, setActive] = useState(0);
  const [speed, setSpeed] = useState<number>(1);
  const [failed, setFailed] = useState(false);
  const { transcript } = media.audio;

  const jumpTo = (index: number) => {
    const el = audio.current;
    if (!el) return;
    el.currentTime = transcript[index]!.start;
    setActive(index);
    void el.play()?.catch((error: unknown) => {
      // Tapping another part or pausing interrupts play(); that is not a failure.
      if (!(error instanceof DOMException && error.name === 'AbortError')) setFailed(true);
    });
  };

  return (
    <div className="p-4 sm:p-5">
      <audio
        ref={audio}
        controls
        preload="metadata"
        src={media.audio.src}
        className="w-full"
        onError={() => setFailed(true)}
        onPlaying={() => setFailed(false)}
        onRateChange={(e) => setSpeed(e.currentTarget.playbackRate)}
        onTimeUpdate={(e) =>
          setActive(activeParagraphIndex(transcript, e.currentTarget.currentTime))
        }
      />
      {failed ? (
        <p role="alert" className="mt-2 text-sm font-medium text-amber-900">
          The audio did not play. Read the words below, or try again.
        </p>
      ) : null}
      <div
        className="mt-3 flex flex-wrap items-center gap-2"
        role="group"
        aria-label="Playback speed"
      >
        <span className="text-sm text-slate-600">Speed</span>
        {SPEEDS.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={speed === value}
            onClick={() => {
              setSpeed(value);
              if (audio.current) audio.current.playbackRate = value;
            }}
            className={cn(
              'min-h-11 min-w-11 rounded-lg border px-3 text-sm font-semibold transition',
              speed === value
                ? 'border-[#146fc2] bg-[#eef7ff] text-[#146fc2]'
                : 'border-slate-200 text-slate-700 hover:bg-slate-50'
            )}
          >
            {value}×
          </button>
        ))}
      </div>
      <p className="mt-4 text-sm text-slate-600">
        Computer-generated voice. Tap any part below to hear it again.
      </p>
      <ol className="mt-2 space-y-1">
        {transcript.map((paragraph, index) => (
          <li key={paragraph.start}>
            <button
              type="button"
              aria-current={active === index ? 'true' : undefined}
              onClick={() => jumpTo(index)}
              className={cn(
                'w-full rounded-lg px-3 py-2 text-left text-base leading-relaxed transition',
                active === index
                  ? 'bg-[#eef7ff] text-slate-900'
                  : 'text-slate-700 hover:bg-slate-50'
              )}
            >
              {paragraph.text}
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
