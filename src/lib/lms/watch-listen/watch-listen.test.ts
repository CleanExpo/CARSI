import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  appendWaterDamageInteractivePilot,
  INTERACTIVE_PILOT_LESSON_IDS,
  mergeLessonInteractivePilots,
} from '@/lib/lms/append-interactive-pilot';
import {
  FIRE_SMOKE_ASBESTOS_LESSON_ID,
  PPE_LESSON_IDS,
  WATCH_LISTEN_ON_HOLD,
  WATER_DAMAGE_HAZARD_LESSON_ID,
  WATER_INTRO_LESSON_IDS,
} from '@/lib/lms/interactive-lesson-ids';
import type { InteractiveActivity } from '@/lib/lms/interactive-experience-types';
import { activeParagraphIndex, formatMediaTime, parseLessonMedia } from '@/lib/lms/lesson-media';
import {
  isInteractiveLessonResource,
  isLessonMedia,
  parseLessonResources,
  type LessonResource,
} from '@/lib/lms/lesson-resources';
import { appendWatchListen } from '@/lib/lms/watch-listen';
import { PPE_EXPERIENCES } from '@/lib/lms/watch-listen/ppe-experiences';
import { WATER_EXPERIENCES } from '@/lib/lms/watch-listen/water-experiences';

const PPE = 'introduction-to-using-personal-protective-equipment';
const WATER = 'water-damage-restoration-fundamentals';
const WATER_INTRO = 'introduction-to-water-damage-restoration';
const EXPERIENCES = [...PPE_EXPERIENCES, ...WATER_EXPERIENCES];
const NONE_HELD: ReadonlySet<string> = new Set();
/** What a lesson carries while it is not on hold. */
const released = (lessonId: string, stored: LessonResource[] = []) =>
  appendWatchListen(PPE, lessonId, stored, NONE_HELD);
const onDisk = (path: string) => join(process.cwd(), 'public', path);
/** Puts the PPE lessons on hold for one block of tests, to prove the switch still hides them. */
const holdPpeLessons = () => {
  const hold = WATCH_LISTEN_ON_HOLD as Set<string>;
  beforeAll(() => PPE_LESSON_IDS.forEach((id) => hold.add(id)));
  afterAll(() => PPE_LESSON_IDS.forEach((id) => hold.delete(id)));
};

describe('PPE lessons on the live course', () => {
  it.each(PPE_LESSON_IDS)('shows the video, audio and optional scenario on %s', (lessonId) => {
    const shown = mergeLessonInteractivePilots(PPE, lessonId, []);
    expect(shown.filter(isLessonMedia)).toHaveLength(1);
    expect(shown.find(isInteractiveLessonResource)?.optional).toBe(true);
    expect(INTERACTIVE_PILOT_LESSON_IDS.has(lessonId)).toBe(true);
  });
});

describe('water damage introduction lessons', () => {
  const lesson = (id: string) => mergeLessonInteractivePilots(WATER_INTRO, id, []);

  it.each(WATER_INTRO_LESSON_IDS)(
    'shows media inside budget and an optional scenario on %s',
    (id) => {
      const media = lesson(id).filter(isLessonMedia);
      expect(media).toHaveLength(1);
      expect(lesson(id).find(isInteractiveLessonResource)?.optional).toBe(true);
      expect(INTERACTIVE_PILOT_LESSON_IDS.has(id)).toBe(true);
      const { video, audio } = media[0]!;
      for (const path of [video.src, video.poster, video.captions, audio.src]) {
        expect(existsSync(onDisk(path)), path).toBe(true);
      }
      expect(statSync(onDisk(video.src)).size).toBeLessThanOrEqual(6 * 1024 * 1024);
      expect(audio.transcript.at(-1)!.start).toBeLessThan(audio.durationSeconds);
    }
  );

  it('gives each of the eight lessons its own scenario and uses every scenario', () => {
    const ids = WATER_INTRO_LESSON_IDS.map(
      (id) => lesson(id).find(isInteractiveLessonResource)?.experience.id
    );
    expect(ids).toEqual(WATER_EXPERIENCES.map((e) => e.id));
    expect(new Set(ids).size).toBe(8);
  });
});

describe('held PPE lessons', () => {
  holdPpeLessons();
  it.each(PPE_LESSON_IDS)('adds nothing to %s and removes a stored copy', (lessonId) => {
    expect(mergeLessonInteractivePilots(PPE, lessonId, [])).toEqual([]);
    const stored = released(lessonId);
    expect(stored).toHaveLength(2);
    const handout = { label: 'Handout', url: '/handout.pdf' } as LessonResource;
    expect(mergeLessonInteractivePilots(PPE, lessonId, [...stored, handout])).toEqual([handout]);
  });
});

describe('watch-and-listen lessons once released', () => {
  it('gives all seven PPE lessons a video, an audio version and an optional scenario', () => {
    expect(PPE_LESSON_IDS).toHaveLength(7);
    for (const lessonId of PPE_LESSON_IDS) {
      expect(released(lessonId).filter(isLessonMedia)).toHaveLength(1);
      expect(released(lessonId).filter(isInteractiveLessonResource)).toHaveLength(1);
      expect(released(lessonId).find(isInteractiveLessonResource)?.optional).toBe(true);
    }
  });

  it('gives each lesson its own scenario', () => {
    const ids = PPE_LESSON_IDS.map(
      (id) => released(id).find(isInteractiveLessonResource)?.experience.id
    );
    expect(new Set(ids).size).toBe(7);
  });

  it('points at files that exist and stay inside the media budget', () => {
    for (const lessonId of PPE_LESSON_IDS) {
      const media = released(lessonId).find(isLessonMedia)!;
      for (const path of [media.video.poster, media.video.captions, media.audio.src]) {
        expect(existsSync(onDisk(path)), path).toBe(true);
      }
      expect(statSync(onDisk(media.video.src)).size).toBeLessThanOrEqual(6 * 1024 * 1024);
      expect(media.audio.transcript.at(-1)!.start).toBeLessThan(media.audio.durationSeconds);
    }
  });

  it('does not duplicate, and leaves other lessons and courses alone', () => {
    const lessonId = PPE_LESSON_IDS[0]!;
    const once = released(lessonId);
    expect(released(lessonId, once)).toHaveLength(once.length);
    for (const slug of ['another-course', 'constructor', '__proto__']) {
      expect(appendWatchListen(slug, lessonId, [], NONE_HELD)).toEqual([]);
    }
    expect(released('another-lesson')).toEqual([]);
  });
});

describe('held material stored somewhere else', () => {
  holdPpeLessons();
  const FIRE = 'fire-smoke-damage-restoration-fundamentals';
  const held = PPE_LESSON_IDS.flatMap((id) => released(id));
  const media = held.find(isLessonMedia)!;
  const links = [
    { label: 'Audio', url: media.audio.src },
    { label: 'Video', url: `${media.video.src}?v=2` },
  ] as LessonResource[];
  const handout = { label: 'Handout', url: '/handout.pdf' } as LessonResource;
  const shown = (slug: string, lessonId: string) =>
    mergeLessonInteractivePilots(slug, lessonId, [...held, ...links, handout]);

  it('is removed from every lesson, leaving only what belongs there', () => {
    expect(held).toHaveLength(14);
    expect(shown('another-course', 'another-lesson')).toEqual([handout]);
    expect(shown(PPE, 'another-lesson')).toEqual([handout]);
    for (const [slug, lessonId, id] of [
      [WATER, WATER_DAMAGE_HAZARD_LESSON_ID, 'water-damage-module-3-pilot'],
      [FIRE, FIRE_SMOKE_ASBESTOS_LESSON_ID, 'fire-smoke-module-3-pilot'],
    ] as const) {
      const [first, second, ...rest] = shown(slug, lessonId);
      expect(first).toEqual(handout);
      expect(second && isInteractiveLessonResource(second) && second.experience.id).toBe(id);
      expect(rest).toEqual([]);
    }
  });
});

describe('held files, however the stored address is written', () => {
  holdPpeLessons();
  const folder = `/courses/${PPE}/media/`;
  const file = `${folder}m1.mp4`;
  const link = (url: string) => ({ label: 'Video', url }) as LessonResource;
  const shown = (stored: LessonResource[]) =>
    mergeLessonInteractivePilots('another-course', 'another-lesson', stored);

  it('keeps every watch-and-listen file in the folder that is held', () => {
    for (const id of PPE_LESSON_IDS) {
      const { video, audio } = released(id).find(isLessonMedia)!;
      for (const path of [video.src, video.poster, video.captions, audio.src]) {
        expect(path.startsWith(folder), path).toBe(true);
      }
    }
  });

  it.each([
    file,
    `${file}?v=9`,
    `${file}#t=1`,
    `${file}?back=../../../..`,
    file.slice(1),
    `https://carsi.com.au${file}`,
    `HTTPS://WWW.CARSI.COM.AU${file.toUpperCase()}`,
    `//cdn.example${file}`,
    `${folder}%6d1.mp4`,
    file.replaceAll('/', '%2F'),
    file.replace('media', '%256dedia'),
    `${folder}./m1.mp4`,
    file.replace('/media/', '/./media/'),
    `${folder}../media/m1.mp4`,
    file.replaceAll('/', '//'),
    `/courses/%23/..${file.slice('/courses'.length)}`,
    `/courses/%3F/..${file.slice('/courses'.length)}`,
    `/_next/image?url=${encodeURIComponent(`${file}?back=../../../..`)}`,
    file.replaceAll('/', '\\'),
    file.replace('media', 'me\tdia'),
    `/_next/image?url=${encodeURIComponent(file)}&w=640`,
    `${folder}not-listed-yet.mp4`,
  ])('removes %s', (url) => {
    expect(shown([link(url)])).toEqual([]);
  });

  it('removes a held file inside any other kind of resource', () => {
    const own = released(PPE_LESSON_IDS[0]!).find(isLessonMedia)!;
    const elsewhere = { ...own, video: { ...own.video, src: '/other.mp4' } };
    expect(shown([elsewhere])).toEqual([]);
  });

  it.each([
    '/handout.pdf',
    `/courses/${PPE}/field-tools/card.md`,
    `/courses/another-course/media/m1.mp4`,
    `${folder}../field-tools/card.md`,
    'https://example.com/100%-cotton.pdf',
  ])('keeps %s', (url) => {
    expect(shown([link(url)])).toEqual([link(url)]);
  });

  it('keeps the files once nothing is held', () => {
    expect(appendWatchListen('another-course', 'x', [link(file)], NONE_HELD)).toEqual([link(file)]);
  });
});

describe('required scenarios stay required', () => {
  it("keeps an optional scenario beside the lesson's own once it is released", () => {
    const optional = released(PPE_LESSON_IDS[0]!).find(isInteractiveLessonResource)!;
    expect(
      appendWaterDamageInteractivePilot(WATER, WATER_DAMAGE_HAZARD_LESSON_ID, [optional]).map(
        (r) => isInteractiveLessonResource(r) && r.experience.id
      )
    ).toEqual([optional.experience.id, 'water-damage-module-3-pilot']);
  });

  const required = (stored: unknown[]) =>
    mergeLessonInteractivePilots(WATER, WATER_DAMAGE_HAZARD_LESSON_ID, parseLessonResources(stored))
      .filter(isInteractiveLessonResource)
      .filter((r) => !r.optional)
      .map((r) => r.experience.id);

  it.each([
    ['nothing stored', []],
    [
      'the scenario stored as optional',
      [{ kind: 'interactive', experienceId: 'water-damage-module-3-pilot', optional: true }],
    ],
    [
      "another lesson's required scenario stored",
      [{ kind: 'interactive', experienceId: 'fire-smoke-module-3-pilot' }],
    ],
    [
      'an optional PPE scenario stored',
      [{ kind: 'interactive', experienceId: 'ppe-eyes', optional: true }],
    ],
  ])('water damage hazards, with %s', (_name, stored) => {
    expect(required(stored)).toEqual(['water-damage-module-3-pilot']);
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

  it.each(EXPERIENCES.flatMap((e) => e.activities.map((a) => [`${e.id}/${a.id}`, a] as const)))(
    '%s',
    (_name, activity) => expect(solvable(activity)).toBe(true)
  );
});

describe('scenario hints', () => {
  it('gives every spotting and ordering task its own hint after a wrong answer', () => {
    for (const a of EXPERIENCES.flatMap((e) => e.activities)) {
      if (a.type === 'hazard-spot' || a.type === 'sequence') {
        expect(a.retryFeedback, a.id).toBeTruthy();
      }
    }
  });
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

  it.each([
    ['a negative start', [{ start: -0.5, text: 'a' }]],
    ['a start that is not a number', [{ start: Number.NaN, text: 'a' }]],
    ['a start past the end', [{ start: 120, text: 'a' }]],
    [
      'starts out of order',
      [
        { start: 5, text: 'a' },
        { start: 5, text: 'b' },
      ],
    ],
    [
      'a part with no words',
      [
        { start: 0, text: ' ' },
        { start: 5, text: 'b' },
      ],
    ],
  ])('refuses a transcript with %s', (_name, transcript) => {
    expect(parseLessonMedia({ ...valid, audio: { ...valid.audio, transcript } })).toBeNull();
  });

  it('finds the paragraph being spoken and formats times', () => {
    const transcript = [0, 10, 25].map((start) => ({ start, text: 'x' }));
    expect(activeParagraphIndex(transcript, 0)).toBe(0);
    expect(activeParagraphIndex(transcript, 10)).toBe(1);
    expect(activeParagraphIndex(transcript, 99)).toBe(2);
    expect(formatMediaTime(65)).toBe('1:05');
  });
});
