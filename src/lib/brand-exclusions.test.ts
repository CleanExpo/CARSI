import { describe, expect, it } from 'vitest';

import brandExclusions from '../../data/brand-exclusions.json';
import { filterExcludedEvents, isExcludedEvent } from './calendar/event-exclusions';
import { buildCalendarCourseEntries } from './calendar/carsi-course-listing';
import { BANNED_PHRASE_RULES, scanText } from './course-kit/iicrc-phrases';
import { scanCourseForBannedPhrases } from './course-kit/scaffold';

// Founder rule: CARSI names no other training business. Every rival in the one owned list
// must be stopped on each path that reads it. No rival name is written in this file; each
// case is built from the list itself, so adding a rival adds its tests.

const rivals = brandExclusions.rivals;

describe('CARSI names no other training business', () => {
  it('the list is not empty (a vacuous list would pass every check below)', () => {
    expect(rivals.length).toBeGreaterThanOrEqual(4);
  });

  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

  it('every entry is well formed and no business is listed twice', () => {
    expect(new Set(rivals.map((r) => norm(r.name))).size).toBe(rivals.length);
    for (const r of rivals) {
      expect(r.name.trim()).not.toBe('');
      expect(r.pattern.trim()).not.toBe('');
      const re = new RegExp(r.pattern, r.flags);
      expect(re.test('')).toBe(false);
      expect(re.test('CARSI')).toBe(false);
      expect(re.test(r.name)).toBe(true);
    }
  });

  it('the businesses the founder named stay on the list', () => {
    const listed = rivals.map((r) => norm(r.name));
    for (const id of ['coach8', 'corestonetraining', 'therestorationgroup', 'learntorestore']) {
      expect(listed).toContain(id);
    }
  });

  const VARIANTS = [
    'COACH-8',
    'Coach\u00a08',
    'CorestoneTraining',
    'https://corestonetraining.example/events',
    'The-Restoration-Group',
    'THE  RESTORATION GROUP',
    'The\u00a0Restoration Group',
    'TheRestorationGroup',
    'https://restorationgroup.co.nz/course',
    'Learn-To-Restore',
    'https://learntorestore.com',
    // Lower-case web addresses (GP-845 point 6).
    'https://example.org/the-restoration-group',
    'https://example.org/therestorationgroup/events',
    'https://example.org/learn-to-restore',
    'https://example.org/learn-to-restore/dates',
    // Encoded addresses, with a broken code elsewhere in the address (point 8).
    'https://example.org/The%20Restoration%20Group?x=%',
    'https://example.org/the%20restoration%20group?x=%zz',
    'https://example.org/%54he%2520Restoration%2520Group',
    // A letter written as a code: found only by decoding, past a broken code, twice, or in lower case.
    'https://example.org/Core%73tone-Training?x=%zz',
    'https://example.org/Core%2573tone-Training',
    'https://example.org/%74he%20restoration%20group',
    // The spaced form where it names a business (point 7), and a hidden character inside a name.
    'Learn To Restore',
    'LEARN TO RESTORE Pty Ltd',
    'Learn\u00adTo\u200bRestore',
  ];

  for (const v of VARIANTS) {
    it(`a spelling variant is caught everywhere: ${JSON.stringify(v)}`, () => {
      expect(scanText(`Training by ${v} this month.`).length).toBeGreaterThan(0);
      expect(isExcludedEvent({ title: `Workshop with ${v}` })).toBe(true);
      expect(isExcludedEvent({ location_name: v })).toBe(true);
      expect(isExcludedEvent({ description: `Hosted by ${v}` })).toBe(true);
    });
  }

  it('a name hidden in an encoded event link is caught', () => {
    expect(isExcludedEvent({ event_url: 'https://example.org/The%20Restoration%20Group' })).toBe(true);
  });

  const ORDINARY = [
    'the restoration group met to discuss the job',
    'The restoration group was made up of four technicians.',
    'a corestone in weathered granite',
    'Scorestone flooring workshop',
    'Coach 80 participants through the drying set-up',
    'Meet the restoration groups in your region',
    'Learn to restore a flooded carpet',
    // Title-case and capital headings that teach (GP-845 point 7).
    'Learn To Restore a Carpet',
    'How to Learn To Restore Timber Floors',
    'LEARN TO RESTORE TIMBER FLOORS',
    'Start with Learn To Restore a Carpet',
    '/courses/learn-to-restore-carpet',
    'Save 20% when the restoration group books together',
  ];

  for (const copy of ORDINARY) {
    it(`ordinary words are not treated as a business name: ${JSON.stringify(copy)}`, () => {
      expect(scanText(copy)).toEqual([]);
      expect(isExcludedEvent({ title: copy })).toBe(false);
    });
  }

  it('every match holds the letters the wording check looks for first', () => {
    for (const r of rivals) {
      expect(r.letters).toMatch(/^[a-z0-9]{5,}$/);
      expect(norm(r.name)).toContain(r.letters);
    }
    for (const v of VARIANTS.filter((v) => !v.includes('%'))) {
      expect(rivals.some((r) => norm(v).includes(r.letters)), v).toBe(true);
    }
  });

  it('the rules list given to the live-site audit still holds every business', () => {
    for (const r of rivals) {
      expect(BANNED_PHRASE_RULES.some((rule) => rule.re.test(r.name)), r.name).toBe(true);
    }
  });

  describe('an event is read in full, whatever the field is called', () => {
    const clean = {
      id: '1',
      title: 'Water restoration workshop',
      industry_categories: ['Restoration'],
      featured: false,
      location_lat: null,
    };
    const name = rivals[1].name;

    it('keeps an event that names nobody', () => {
      expect(isExcludedEvent(clean)).toBe(false);
    });

    for (const field of [
      'organiser_url',
      'ticket_url',
      'image_url',
      'location_address',
      'location_city',
      'price_range',
      'a_field_added_later',
    ]) {
      it(`removes it for ${field}`, () => {
        expect(isExcludedEvent({ ...clean, [field]: `See ${name}` })).toBe(true);
      });
    }

    it('removes it for a name inside a list', () => {
      expect(isExcludedEvent({ ...clean, industry_categories: ['Restoration', name] })).toBe(true);
    });
  });

  it('a course card is dropped when its summary or topic names a business', () => {
    const base = { slug: 'drying', title: 'Drying', short_description: 'Safe drying.', category: 'Water' };
    const named = rivals.flatMap((r, i) => [
      { ...base, slug: `s-${i}`, short_description: `By ${r.name}` },
      { ...base, slug: `c-${i}`, category: r.name },
    ]);
    expect(buildCalendarCourseEntries([base, ...named]).map((e) => e.slug)).toEqual(['drying']);
  });

  describe('a course is scanned as the learner meets it', () => {
    const scan = (over: { title?: string; module?: string; lesson?: string; body?: string }) =>
      scanCourseForBannedPhrases({
        slug: 'demo',
        title: over.title ?? 'Demo',
        cecHours: 0,
        modules: [
          {
            title: over.module ?? 'Module',
            lessons: [{ id: 'l1', title: over.lesson ?? 'Lesson', contentBody: over.body ?? '<p>Safe.</p>' }],
          },
        ],
      }).map((h) => h.where);

    it('finds nothing in a clean course', () => {
      expect(scan({})).toEqual([]);
    });

    it('finds a name in a course, module or lesson title and says which', () => {
      expect(scan({ title: 'LearnToRestore' })).toEqual(['course title']);
      expect(scan({ module: 'LearnToRestore' })).toEqual(['module title (LearnToRestore)']);
      expect(scan({ lesson: 'LearnToRestore' })).toEqual(['l1 lesson title']);
    });

    for (const body of [
      '<p>Learn<strong>To</strong>Restore</p>',
      '<p>Core<!-- note -->stone Training</p>',
      '<p>Core&#115;tone Training</p>',
      '<img src="x.png" alt="Corestone Training">',
      "<img alt='A > B, Corestone Training' src=x.png>",
      '<a href="https://restorationgroup.co.nz">Read more</a>',
      '<a title="LearnToRestore" href="/x">Read more</a>',
    ]) {
      it(`finds the name in ${body}`, () => {
        expect(scan({ body })).not.toEqual([]);
      });
    }

    it('reads separate blocks as separate text', () => {
      expect(scan({ body: '<p>Book with Corestone</p><p class="x">Training starts Monday</p>' })).toEqual([
        'l1 (Lesson)',
      ]);
      expect(scan({ body: '<p>We met the</p><p>restoration group</p>' })).toEqual([]);
    });

    it('checks a link target for names only, not for wording', () => {
      const word = 'course';
      // The same words are refused in the text a learner reads.
      expect(scan({ body: `<p>IICRC ${word}</p>` })).not.toEqual([]);
      expect(scan({ body: `<a href="/legacy/iicrc-${word}">Read more</a>` })).toEqual([]);
    });
  });

  it('two fields never combine into a business name', () => {
    // Joined, these two fields would read "Book with The Restoration Group Services".
    expect(isExcludedEvent({ title: 'Book with The', organiser_name: 'Restoration Group Services' })).toBe(false);
  });

  for (const r of rivals) {
    it(`course content naming ${r.name} is flagged`, () => {
      const hits = scanText(`Book the next workshop with ${r.name} this month.`);
      expect(hits.some((h) => h.message.includes(r.name))).toBe(true);
    });

    it(`a calendar event organised by ${r.name} is removed`, () => {
      const event = { title: 'Water restoration workshop', organiser_name: r.name, event_url: null };
      expect(isExcludedEvent(event)).toBe(true);
      expect(filterExcludedEvents([event])).toEqual([]);
    });
  }

  it('stays fast on a long unbroken text, such as an image written into a link', () => {
    const start = performance.now();
    expect(scanText('A'.repeat(200_000))).toEqual([]);
    expect(isExcludedEvent({ image_url: `data:image/png;base64,${'A'.repeat(200_000)}` })).toBe(false);
    expect(performance.now() - start).toBeLessThan(2_000);
  }, 120_000);

  it('ordinary course copy is not flagged', () => {
    const copy = 'Learn to restore water-damaged carpet with a restoration crew, step by step.';
    expect(scanText(copy)).toEqual([]);
    expect(isExcludedEvent({ title: copy, organiser_name: 'CARSI', event_url: null })).toBe(false);
  });
});
