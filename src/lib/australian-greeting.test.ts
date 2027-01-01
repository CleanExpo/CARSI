import { describe, expect, it } from 'vitest';

import { australianGreeting } from '@/lib/australian-greeting';

describe('australianGreeting', () => {
  it.each([
    // Sydney is UTC+11 in January and UTC+10 in July.
    ['2026-01-10T20:30:00Z', 'Good morning'],
    ['2026-01-11T02:00:00Z', 'Good afternoon'],
    ['2026-01-11T06:30:00Z', 'Good evening'],
    ['2026-07-10T14:30:00Z', 'Good morning'],
  ])('at %s says %s', (iso, greeting) => {
    expect(australianGreeting(new Date(iso))).toBe(greeting);
  });
});
