/**
 * GP-536 — Central server-side AI eligibility checks.
 * Uses deterministic heuristics only (no model calls on user content).
 */

import {
  matchesOriginalOnly,
  scanRelatedForStandardExcerpts,
  scanTextForStandardExcerpt,
  type StandardExcerptHit,
} from '@/lib/course-kit/standards-excerpt';

import { logAiProcessingBlocked } from './audit-log';
import { AiProcessingBlockedError } from './errors';
import type { AiEligibilityVerdict, AiTextField, AiWorkflowId } from './types';

const STANDARDS_STORE_MARKERS =
  /\b(?:gilmoreglobal|iicrc\.gilmoreglobal|standards?\s+subscription|IICRC\s+webstore|standards\s+summit\s+draft)\b/i;

const MIN_SUBSCRIPTION_PASTE_LEN = 400;

function firstBlockedVerdict(hits: StandardExcerptHit[]): Extract<AiEligibilityVerdict, { eligible: false }> {
  const h = hits[0];
  return {
    eligible: false,
    code: 'iicrc_standard_excerpt',
    reason:
      'Text matches the IICRC standard excerpt heuristic (protected IP must not enter AI tooling).',
    where: h.where,
  };
}

function assessSubscriptionPaste(text: string, where?: string): AiEligibilityVerdict | null {
  if (text.length < MIN_SUBSCRIPTION_PASTE_LEN) return null;
  if (!STANDARDS_STORE_MARKERS.test(text)) return null;
  if (!scanTextForStandardExcerpt(text)) {
    // Large paste referencing the standards store without cite-density still blocked.
    if (/\b(?:ANSI\s*\/\s*)?IICRC\s*\/?\s*S\s*-?\d{3}\b/i.test(text)) {
      return {
        eligible: false,
        code: 'standards_subscription_paste',
        reason:
          'Long text references the IICRC standards subscription channel alongside S-standard mentions.',
        where,
      };
    }
  }
  return null;
}

/** Assess a set of outbound text fields (user input, prompts, context blocks). */
export function assessAiPayload(fields: AiTextField[]): AiEligibilityVerdict {
  const nonempty = fields.filter((f) => typeof f.text === 'string' && f.text.trim().length > 0);
  if (nonempty.length === 0) return { eligible: true };

  // The same scanner as the course tools. A standard named in one of a person's messages counts for
  // their others, but each message is judged on its own signs. Our own instructions and the
  // assistant's earlier replies name standards all the time, so they are read alone and never make a
  // person's message look like a copy. A chat sends every earlier reply again, and nobody pasted
  // those, so they get only the original check: a wider one would lock the whole chat.
  const ours = nonempty.filter((f) => f.role === 'system');
  const replies = nonempty.filter((f) => f.role === 'assistant');
  const theirs = nonempty.filter((f) => f.role !== 'system' && f.role !== 'assistant');
  const excerptHits = [
    ...ours.flatMap((f) => scanTextForStandardExcerpt(f.text, f.where) ?? []),
    ...replies.flatMap((f) =>
      matchesOriginalOnly(f.text) ? (scanTextForStandardExcerpt(f.text, f.where) ?? []) : []
    ),
    ...scanRelatedForStandardExcerpts(theirs, { addUp: false }),
  ];
  if (excerptHits.length > 0) return firstBlockedVerdict(excerptHits);

  for (const field of nonempty) {
    const sub = assessSubscriptionPaste(field.text, field.where);
    if (sub && !sub.eligible) return sub;

    if (field.sourceClass === 'iicrc_standards_ip_risk') {
      return {
        eligible: false,
        code: 'unknown_restricted',
        reason: 'Field is classified as restricted IICRC standards IP.',
        where: field.where,
      };
    }
  }

  return { eligible: true };
}

export function assertAiPayloadEligible(
  fields: AiTextField[],
  opts: { workflow: AiWorkflowId; userMessage: string }
): void {
  const verdict = assessAiPayload(fields);
  if (!verdict.eligible) {
    logAiProcessingBlocked({
      workflow: opts.workflow,
      code: verdict.code,
      where: verdict.where,
    });
    throw new AiProcessingBlockedError(verdict, opts.userMessage, opts.workflow);
  }
}