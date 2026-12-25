import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  INTERACTIVE_PILOT_LESSON_IDS,
  mergeLessonInteractivePilots,
} from '@/lib/lms/append-interactive-pilot';
import { PPE_LESSON_IDS } from '@/lib/lms/interactive-lesson-ids';
import type { InteractiveActivity } from '@/lib/lms/interactive-experience-types';
import { activeParagraphIndex, formatMediaTime, parseLessonMedia } from '@/lib/lms/lesson-media';
import {
  isInteractiveLessonResource,
  isLessonMedia,
  parseLessonResources,
} from '@/lib/lms/lesson-resources';
import { PPE_EXPERIENCES } from '@/lib/lms/watch-listen/ppe-experiences';

const PPE = 'introduction-to-using-personal-protective-equipment';
const HELD_LESSON_ID = '43f53d14-9c32-42aa-836f-f5faf4cf4752';
const PLAYABLE_LESSON_IDS = PPE_LESSON_IDS.filter((id) => id !== HELD_LESSON_ID);
const onDisk = (path: string) => join(process.cwd(), 'public', path);

describe('watch-and-listen lessons', () => {
  it('gives all seven PPE lessons a job scenario, and all but the held one a video and audio', () => {
    expect(PPE_LESSON_IDS).toHaveLength(7);
    expect(PLAYABLE_LESSON_IDS).toHaveLength(6);
    for (const lessonId of PPE_LESSON_IDS) {
      const resources = mergeLessonInteractivePilots(PPE, lessonId, []);
      expect(resources.filter(isLessonMedia)).toHaveLength(lessonId === HELD_LESSON_ID ? 0 : 1);
      expect(resources.filter(isInteractiveLessonResource)).toHaveLength(1);
      expect(resources.find(isInteractiveLessonResource)?.optional).toBe(true);
      expect(INTERACTIVE_PILOT_LESSON_IDS.has(lessonId)).toBe(true);
    }
  });

  it('keeps held media off the page even when the stored lesson carries a copy', () => {
    const stored = mergeLessonInteractivePilots(PPE, PLAYABLE_LESSON_IDS[0]!, []);
    expect(stored.filter(isLessonMedia)).toHaveLength(1);
    const shown = mergeLessonInteractivePilots(PPE, HELD_LESSON_ID, stored);
    expect(shown.filter(isLessonMedia)).toHaveLength(0);
  });

  it('gives each lesson its own scenario', () => {
    const ids = PPE_LESSON_IDS.map(
      (id) =>
        mergeLessonInteractivePilots(PPE, id, []).find(isInteractiveLessonResource)?.experience.id
    );
    expect(new Set(ids).size).toBe(7);
  });

  it('points at files that exist and stay inside the media budget', () => {
    for (const lessonId of PLAYABLE_LESSON_IDS) {
      const media = mergeLessonInteractivePilots(PPE, lessonId, []).find(isLessonMedia)!;
      for (const path of [media.video.poster, media.video.captions, media.audio.src]) {
        expect(existsSync(onDisk(path)), path).toBe(true);
      }
      expect(statSync(onDisk(media.video.src)).size).toBeLessThanOrEqual(6 * 1024 * 1024);
      expect(media.audio.transcript.at(-1)!.start).toBeLessThan(media.audio.durationSeconds);
    }
  });

  it('does not duplicate, and leaves other lessons and courses alone', () => {
    const lessonId = PLAYABLE_LESSON_IDS[0]!;
    const once = mergeLessonInteractivePilots(PPE, lessonId, []);
    expect(mergeLessonInteractivePilots(PPE, lessonId, once)).toHaveLength(once.length);
    expect(mergeLessonInteractivePilots('another-course', lessonId, [])).toHaveLength(0);
    expect(mergeLessonInteractivePilots(PPE, 'another-lesson', [])).toHaveLength(0);
  });
});

describe('PPE scenarios can be completed', () => {
  const solvable = (a: InteractiveActivity): boolean => {
    switch (a.type) {
      case 'scenario':
        return a.steps.every((s) => s.choices.filter((c) => c.correct).length === 1);
      case 'decision':
        return a.choices.filter((c) => c.correct).length === 1;
      case 'sequence':
        return (
          [...a.correctOrder].sort((x, y) => x - y).join() === a.items.map((_, i) => i).join() &&
          a.correctOrder.join() !== a.items.map((_, i) => i).join()
        );
      case 'hazard-spot':
        return a.correctIds.every((id) => a.options.some((o) => o.id === id));
      case 'knowledge':
        return a.options.some((o) => o.id === a.correctId);
      case 'diagram':
        return a.hotspots.length > 0;
    }
  };

  it.each(PPE_EXPERIENCES.flatMap((e) => e.activities.map((a) => [`${e.id}/${a.id}`, a] as const)))(
    '%s',
    (_name, activity) => expect(solvable(activity)).toBe(true)
  );
});

describe('parseLessonMedia', () => {
  const valid = {
    kind: 'lesson-media',
    video: { src: '/a.mp4', poster: '/a.webp', captions: '/a.vtt', durationSeconds: 60 },
    audio: { src: '/a.mp3', durationSeconds: 120, transcript: [{ start: 0, text: 'Hello.' }] },
  };

  it('accepts complete media through parseLessonResources', () => {
    expect(parseLessonResources([valid]).filter(isLessonMedia)).toHaveLength(1);
  });

  it('refuses media without captions, without a transcript, or from another site', () => {
    expect(parseLessonMedia({ ...valid, video: { ...valid.video, captions: '' } })).toBeNull();
    expect(parseLessonMedia({ ...valid, audio: { ...valid.audio, transcript: [] } })).toBeNull();
    for (const src of ['https://elsewhere.example/a.mp4', '//elsewhere.example/a.mp4']) {
      expect(parseLessonMedia({ ...valid, video: { ...valid.video, src } })).toBeNull();
    }
  });

  it('finds the paragraph being spoken and formats times', () => {
    const transcript = [0, 10, 25].map((start) => ({ start, text: 'x' }));
    expect(activeParagraphIndex(transcript, 0)).toBe(0);
    expect(activeParagraphIndex(transcript, 10)).toBe(1);
    expect(activeParagraphIndex(transcript, 99)).toBe(2);
    expect(formatMediaTime(65)).toBe('1:05');
  });
});
