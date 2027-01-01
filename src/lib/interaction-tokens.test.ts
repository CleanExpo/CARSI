import { describe, expect, it } from 'vitest';

import {
  CARSI_LEARNER_BTN_PRIMARY,
  CARSI_LEARNER_CARD_LINK,
  CARSI_PROGRESS_TRACK,
} from '@/lib/interaction-tokens';

describe('interaction tokens', () => {
  it('primary learner CTA honours reduced motion on press', () => {
    expect(CARSI_LEARNER_BTN_PRIMARY).toContain('motion-safe:active:scale-[0.98]');
    expect(CARSI_LEARNER_BTN_PRIMARY).toContain('motion-reduce:active:scale-100');
  });

  it('card links include focus ring from campus shell', () => {
    expect(CARSI_LEARNER_CARD_LINK).toContain('focus-visible:ring');
  });

  it('progress track pairs with global learner bar animation', () => {
    expect(CARSI_PROGRESS_TRACK).toContain('learner-home-bar');
    expect(CARSI_PROGRESS_TRACK).toContain('carsi-progress-track');
  });
});
