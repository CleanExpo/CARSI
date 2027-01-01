'use client';

import { useSyncExternalStore } from 'react';

import { COACHING_EMAIL_TIME_ZONE, formatSessionTime } from '@/lib/coaching-portal/session-time';

const noChanges = () => () => {};

/**
 * A session time in the reader's own zone. The server cannot know that zone, so its first render
 * names Sydney time and the browser swaps in the local one, instead of a mismatch between the two.
 */
export function SessionTime({ at }: { at: string }) {
  const label = useSyncExternalStore(
    noChanges,
    () => formatSessionTime(at),
    () => formatSessionTime(at, COACHING_EMAIL_TIME_ZONE)
  );
  return <time dateTime={at}>{label}</time>;
}
