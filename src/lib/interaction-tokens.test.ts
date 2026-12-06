import { describe, expect, it } from 'vitest';

import {
  CARSi_LEARNER_BTN_PRIMARY,
  CARSi_LEARNER_CARD_LINK,
  CARSi_PROGRESS_TRACK,
} from '@/lib/interaction-tokens';

describe('interaction tokens (P3)', () => {
  it('primary learner CTA honours reduced motion on press', () => {
    expect(CARSi_LEARNER_BTN_PRIMARY).toContain('motion-safe:active:scale-[0.98]');
    expect(CARSi_LEARNER_BTN_PRIMARY).toContain('motion-reduce:active:scale-100');
  });

  it('card links include focus ring from campus shell', () => {
    expect(CARSi_LEARNER_CARD_LINK).toContain('focus-visible:ring');
  });

  it('progress track pairs with global learner bar animation', () => {
    expect(CARSi_PROGRESS_TRACK).toContain('learner-home-bar');
    expect(CARSi_PROGRESS_TRACK).toContain('carsi-progress-track');
  });
});