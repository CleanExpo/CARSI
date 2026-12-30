'use client';

import { Button } from '@/components/ui/button';
import type { DeliveryView } from '@/types/iicrc-renewal';

export type DeliveryAnswer = { delivery: 'sent' | 'not_sent'; attempt: string };

/** The email's status in words: one that has only just been handed over is still being sent. */
export function deliveryLabel(row: DeliveryView): string {
  if (row.status !== 'unconfirmed') return row.status;
  return row.needs_delivery_check ? 'check needed' : 'sending';
}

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
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; detail?: unknown };
    if (res.status !== 202 && res.ok && data.ok !== false) return null;
    return typeof data.detail === 'string' ? data.detail : 'The request could not be completed.';
  } catch {
    return 'No answer from the server. Refresh the page and check the status before trying again.';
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
