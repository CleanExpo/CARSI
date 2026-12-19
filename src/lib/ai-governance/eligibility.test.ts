import { describe, expect, it } from 'vitest';

import { assessAiPayload, assertAiPayloadEligible } from './eligibility';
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

const CLEAN_OUTLINE =
  'Module 1 introduces water damage categories and the CARSI drying workflow, aligned to ' +
  'ANSI/IICRC S500. Learners practise psychrometric readings using a 230 V hygrometer.';

describe('assessAiPayload (GP-536)', () => {
  it('allows CARSI-authored outline with nominative S500 reference', () => {
    expect(assessAiPayload([{ text: CLEAN_OUTLINE, where: 'outline' }])).toEqual({ eligible: true });
  });

  it('blocks pasted standard-body text before any provider call', () => {
    const v = assessAiPayload([{ text: PASTED_STANDARD_TEXT, where: 'user' }]);
    expect(v.eligible).toBe(false);
    if (!v.eligible) expect(v.code).toBe('iicrc_standard_excerpt');
  });

  it('assertAiPayloadEligible throws AiProcessingBlockedError', () => {
    expect(() =>
      assertAiPayloadEligible([{ text: PASTED_STANDARD_TEXT }], {
        workflow: 'margot_public_chat',
        userMessage: 'blocked',
      })
    ).toThrow(AiProcessingBlockedError);
  });
});