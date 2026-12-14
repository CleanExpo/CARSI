import { describe, expect, it } from 'vitest';

import brandExclusions from '../../data/brand-exclusions.json';
import { filterExcludedEvents, isExcludedEvent } from './calendar/event-exclusions';
import { scanText } from './course-kit/iicrc-phrases';

// Founder rule: CARSI names no other training business. Every rival in the one owned list
// must be stopped on each path that reads it. No rival name is written in this file; each
// case is built from the list itself, so adding a rival adds its tests.

const rivals = brandExclusions.rivals;

describe('CARSI names no other training business', () => {
  it('the list is not empty (a vacuous list would pass every check below)', () => {
    expect(rivals.length).toBeGreaterThanOrEqual(4);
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

  it('ordinary course copy is not flagged', () => {
    const copy = 'Learn to restore water-damaged carpet with a restoration crew, step by step.';
    expect(scanText(copy)).toEqual([]);
    expect(isExcludedEvent({ title: copy, organiser_name: 'CARSI', event_url: null })).toBe(false);
  });
});
