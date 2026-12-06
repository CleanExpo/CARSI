import { describe, expect, it } from 'vitest';

import {
  pathwayNavGranted,
  resolveContextualNavSnapshot,
  shouldShowPathwaysNavLink,
  shouldShowTeamNavLink,
  teamNavGranted,
} from './learner-contextual-nav';

describe('learner-contextual-nav', () => {
  it('grants pathway nav when any pathway course is enrolled', () => {
    expect(pathwayNavGranted({ pathways: [{ courses: [{ enrolled: false }] }] })).toBe(false);
    expect(pathwayNavGranted({ pathways: [{ courses: [{ enrolled: true }] }] })).toBe(true);
  });

  it('grants team nav only when a team object is present', () => {
    expect(teamNavGranted(null)).toBe(false);
    expect(teamNavGranted({ id: 't1' })).toBe(true);
  });

  it('keeps nav link on pathway route when access is not granted (deep link)', () => {
    expect(shouldShowPathwaysNavLink('none', true, 'ready')).toBe(true);
    expect(shouldShowPathwaysNavLink('none', true, 'loading')).toBe(false);
    expect(shouldShowPathwaysNavLink('none', false, 'ready')).toBe(false);
  });

  it('keeps team link on team route when access unknown after error', () => {
    expect(shouldShowTeamNavLink('unknown', true, 'error')).toBe(true);
    expect(shouldShowTeamNavLink('unknown', true, 'loading')).toBe(false);
  });

  it('resolves ready snapshot from entitlement booleans', () => {
    expect(
      resolveContextualNavSnapshot({
        loadState: 'ready',
        pathwaysEnrolled: true,
        hasTeam: false,
      })
    ).toEqual({
      loadState: 'ready',
      pathwaysAccess: 'granted',
      teamAccess: 'none',
    });
  });
});