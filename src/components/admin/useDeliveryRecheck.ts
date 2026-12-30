'use client';

import { useEffect } from 'react';

import type { DeliveryView } from '@/types/iicrc-renewal';

/**
 * An open page says "sending" until it is loaded again. Load it again when the first email still
 * being sent is due for a check, so staff are asked without having to refresh.
 */
export function useDeliveryRecheck(rows: DeliveryView[], load: () => Promise<unknown>): void {
  const due = rows
    .map((r) => r.delivery_check_at)
    .filter((t): t is string => Boolean(t))
    .sort()[0];
  useEffect(() => {
    if (!due) return;
    // A second late, so the server agrees that the time has come.
    const wait = Math.max(Date.parse(due) - Date.now(), 0) + 1000;
    const timer = setTimeout(() => void load(), wait);
    return () => clearTimeout(timer);
  }, [due, load]);
}
