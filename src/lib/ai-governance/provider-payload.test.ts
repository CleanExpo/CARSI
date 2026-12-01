import { describe, expect, it } from 'vitest';

import { assertEligibleOpenRouterPayload } from './provider-payload';
import { AiProcessingBlockedError } from './errors';

const PAD =
  'Water damage restoration work follows a structured assessment, drying and verification ' +
  'process across affected materials and assemblies in the built environment. ';

const PASTED_STANDARD_TEXT =
  PAD +
  'Per ANSI/IICRC S500 the restorer shall establish drying goals. See 12.3.4, 12.3.5 and ' +
  '10.6.2 for psychrometric requirements. The restorer shall document moisture readings daily ' +
  'and shall verify the drying goal per Section 13.4 before demobilisation. ' +
  PAD;

describe('assertEligibleOpenRouterPayload (GP-536 QA)', () => {
  it('enforces combined-user scan for Margot workflows', () => {
    const intro =
      PAD +
      PAD +
      'This question is about psychrometry on a drying job, nominally aligned to ANSI/IICRC S500. ';
    const procedures =
      'The restorer shall establish drying goals. See Section 12.3.4, 12.3.5 and 10.6.2. ' +
      'The restorer shall document moisture readings daily and shall verify the drying goal per Section 13.4. ';
    expect(() =>
      assertEligibleOpenRouterPayload(
        [
          { role: 'system', content: 'You are Margot.' },
          { role: 'user', content: intro },
          { role: 'user', content: procedures },
        ],
        'margot_public_chat'
      )
    ).toThrow(AiProcessingBlockedError);
  });

  it('does not apply combined-user scan to admin course builder workflow', () => {
    const intro =
      PAD +
      'Course outline nominally aligned to ANSI/IICRC S500 for learners in Melbourne. ';
    const procedures =
      'The restorer shall document moisture readings daily and shall verify goals per Section 13.4. ';
    expect(() =>
      assertEligibleOpenRouterPayload(
        [
          { role: 'system', content: 'builder' },
          { role: 'user', content: intro },
          { role: 'user', content: procedures },
        ],
        'course_builder'
      )
    ).not.toThrow();
  });
});