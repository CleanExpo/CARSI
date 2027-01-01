'use client';

import { useEffect } from 'react';

import type { DeliveryView } from '@/types/iicrc-renewal';

const AGAIN_MS = 10_000;

/**
 * An open page says "sending" until it is loaded again. Load it again when the first email still
 * being sent is due for a check, and keep trying while it stays that way: this computer's clock may
 * be ahead of the server's, or a load may fail.
 */
export function useDeliveryRecheck(rows: DeliveryView[], load: () => Promise<unknown>): void {
  const due = rows
    .map((r) => r.delivery_check_at)
    .filter((t): t is string => Boolean(t))
    .sort()[0];
  useEffect(() => {
    if (!due) return;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const reloadIn = (wait: number) => {
      timer = setTimeout(() => {
        void load()
          .catch(() => {})
          .finally(() => {
            if (!stopped) reloadIn(AGAIN_MS);
          });
      }, wait);
    };
    reloadIn(Math.max(Date.parse(due) - Date.now(), 0) + 1000);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [due, load]);
}
