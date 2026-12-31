import { describe, expect, it } from 'vitest';

import { isPastSession } from './session-receipt';
import { formatSessionTime, pickUpcomingSession } from './session-time';

const NOW = new Date('2027-02-01T00:00:00Z');
const at = (iso: string, status = 'scheduled', durationMinutes = 60) => ({
  scheduledAt: iso,
  status,
  durationMinutes,
});

describe('formatSessionTime', () => {
  // The Sessions page crashed on this: Intl refuses `dateStyle` together with `timeZoneName`.
  it('names the day, the time and the zone', () => {
    const label = formatSessionTime('2027-02-03T23:30:00Z', 'Australia/Sydney');
    expect(label).toContain('Thursday');
    expect(label).toContain('4 February 2027');
    expect(label).toMatch(/10:30\s?am/i);
    expect(label).toMatch(/AEDT|GMT\+11/);
  });
});

describe('pickUpcomingSession', () => {
  it('is the next one, not the furthest away', () => {
    const next = at('2027-02-05T00:00:00Z');
    expect(pickUpcomingSession([at('2027-04-05T00:00:00Z'), next], NOW)).toBe(next);
  });

  it('keeps a session that is still running, so the meeting link stays up', () => {
    const running = at('2027-01-31T23:30:00Z');
    expect(pickUpcomingSession([running], NOW)).toBe(running);
    expect(isPastSession(running, NOW)).toBe(false);
  });

  it('ignores finished, cancelled and completed sessions', () => {
    const rows = [
      at('2027-01-31T20:00:00Z'),
      at('2027-02-05T00:00:00Z', 'cancelled'),
      at('2027-02-05T00:00:00Z', 'completed'),
    ];
    expect(pickUpcomingSession(rows, NOW)).toBeNull();
    expect(isPastSession(rows[0], NOW)).toBe(true);
  });
});
