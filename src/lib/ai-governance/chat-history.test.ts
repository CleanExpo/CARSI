import { describe, expect, it } from 'vitest';

import { assessSplitUserTurnExcerpt, combineUserTurnsForScan } from './chat-history';

const PAD =
  'Water damage restoration work follows a structured assessment, drying and verification ' +
  'process across affected materials and assemblies in the built environment. ';

const PASTED_STANDARD_TEXT =
  PAD +
  'Per ANSI/IICRC S500 the restorer shall establish drying goals. See 12.3.4, 12.3.5 and ' +
  '10.6.2 for psychrometric requirements. The restorer shall document moisture readings daily ' +
  'and shall verify the drying goal per Section 13.4 before demobilisation. ' +
  PAD;

describe('assessSplitUserTurnExcerpt (GP-536 QA)', () => {
  it('joins user turns for scanning', () => {
    expect(
      combineUserTurnsForScan([
        { role: 'user', content: 'Part A' },
        { role: 'assistant', content: 'ok' },
        { role: 'user', content: 'Part B' },
      ])
    ).toBe('Part A\n\nPart B');
  });

  it('blocks standard text split across two user messages', () => {
    const intro =
      PAD +
      PAD +
      'This question is about psychrometry on a drying job, nominally aligned to ANSI/IICRC S500. ';
    const procedures =
      'The restorer shall establish drying goals. See Section 12.3.4, 12.3.5 and 10.6.2. ' +
      'The restorer shall document moisture readings daily and shall verify the drying goal per Section 13.4. ';
    const soloIntro = assessSplitUserTurnExcerpt([{ role: 'user', content: intro }]);
    const soloProc = assessSplitUserTurnExcerpt([{ role: 'user', content: procedures }]);
    expect(soloIntro).toBeNull();
    expect(soloProc).toBeNull();

    const combined = assessSplitUserTurnExcerpt([
      { role: 'user', content: intro },
      { role: 'user', content: procedures },
    ]);
    expect(combined).not.toBeNull();
    expect(combined?.eligible).toBe(false);
  });
});