import { describe, expect, it } from 'vitest';

import { interactiveExperienceAnchorId } from '@/lib/lms/interactive-player-anchor';

describe('interactiveExperienceAnchorId', () => {
  it('prefixes experience id for stable in-page targets', () => {
    expect(interactiveExperienceAnchorId('water-damage-module-3-pilot')).toBe(
      'interactive-experience-water-damage-module-3-pilot'
    );
  });
});