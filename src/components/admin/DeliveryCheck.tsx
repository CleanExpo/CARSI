'use client';

import { Button } from '@/components/ui/button';
import type { DeliveryView } from '@/types/iicrc-renewal';

export type DeliveryAnswer = { delivery: 'sent' | 'not_sent'; attempt: string };

/**
 * What to post for a row. An answer names the row differently from a retry: an older server, which
 * a page can still reach during a release or after a rollback, would take it for a retry and send.
 */
export const submissionRequest = (id: string, answer?: DeliveryAnswer) =>
  answer ? { answerFor: id, ...answer } : { submissionId: id };

/** The email's status in words: one that has only just been handed over is still being sent. */
export function deliveryLabel(row: DeliveryView): string {
  if (row.status !== 'unconfirmed') return row.status;
  return row.needs_delivery_check ? 'check needed' : 'sending';
}

const NO_ANSWER =
  'No clear answer from the server. Refresh the page and check the status before trying again.';

/**
 * POST a send, a retry or an answer. Returns what to tell staff, or null when there is nothing to
 * add to the refreshed page.
 */
export async function postSubmission(body: Record<string, unknown>): Promise<string | null> {
  try {
    const res = await fetch('/api/admin/iicrc-cec-submissions', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => null)) as { ok?: boolean; detail?: unknown } | null;
    if (!data) return NO_ANSWER;
    if (res.status !== 202 && res.ok && data.ok === true) return null;
    return typeof data.detail === 'string' ? data.detail : 'The request could not be completed.';
  } catch {
    return NO_ANSWER;
  }
}

/** GP-912: asks staff what became of an email that may have gone. Shown only when that is needed. */
export function DeliveryCheck({
  row,
  disabled,
  onAnswer,
}: {
  row: DeliveryView;
  disabled: boolean;
  onAnswer: (answer: DeliveryAnswer) => void;
}) {
  if (!row.needs_delivery_check) return null;
  const attempt = row.delivery_attempt;
  return (
    <div className="flex max-w-[260px] flex-col gap-2">
      <p className="text-xs text-amber-200/90">
        This email may already have reached the IICRC. Look for it in the Mailtrap sending log, then
        say what you found.
      </p>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="border-white/15 text-white/75"
        disabled={disabled}
        onClick={() => onAnswer({ delivery: 'sent', attempt })}
      >
        It was sent
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="border-white/15 text-white/75"
        disabled={disabled}
        onClick={() => onAnswer({ delivery: 'not_sent', attempt })}
      >
        It was not sent, send it again
      </Button>
    </div>
  );
}
