import { NextResponse } from 'next/server';

import { requireCron } from '@/lib/server/cron-auth';
import { runLearnerLifecycleNudges } from '@/lib/server/learner-lifecycle-nudges';

/**
 * Learner lifecycle — not-started (48h+), stall (7d idle), completion celebration.
 * In-app notifications idempotent; emails when CARSI_LEARNER_LIFECYCLE_EMAILS_ENABLED=true.
 * Schedule: .github/workflows/notifications-learner-lifecycle.yml
 */
export async function GET(request: Request) {
  const denied = requireCron(request);
  if (denied) return denied;
  if (!process.env.DATABASE_URL?.trim()) {
    return NextResponse.json({ ok: true, dispatched: 0, reason: 'no_database' });
  }

  const url = new URL(request.url);
  const dryRun = url.searchParams.get('dryRun') === 'true';
  const now = new Date();
  const result = await runLearnerLifecycleNudges(now, { dryRun });
  return NextResponse.json({ ok: true, ...result, timestamp: now.toISOString() });
}
