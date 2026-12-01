/**
 * GP-536 QA — adversarial chat patterns (split messages across turns).
 */

import { scanTextForStandardExcerpt } from '@/lib/course-kit/standards-excerpt';

import type { AiEligibilityVerdict } from './types';

type ChatRole = 'user' | 'assistant' | 'system';

export function combineUserTurnsForScan(
  turns: Array<{ role: ChatRole; content: string }>
): string {
  return turns
    .filter((t) => t.role === 'user' && typeof t.content === 'string')
    .map((t) => t.content.trim())
    .filter(Boolean)
    .join('\n\n');
}

/** Detect standard excerpt smuggled across multiple user messages in one conversation. */
export function assessSplitUserTurnExcerpt(
  turns: Array<{ role: ChatRole; content: string }>
): Extract<AiEligibilityVerdict, { eligible: false }> | null {
  const combined = combineUserTurnsForScan(turns);
  if (!combined) return null;
  const hit = scanTextForStandardExcerpt(combined, 'user_turns_combined');
  if (!hit) return null;
  return {
    eligible: false,
    code: 'iicrc_standard_excerpt',
    reason:
      'Combined user messages match the IICRC standard excerpt heuristic (possible split across turns).',
    where: hit.where,
  };
}