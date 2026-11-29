/**
 * Learner lifecycle nudges (enrolled-not-started, stall, completion).
 * In-app notifications run when the cron is called; emails are OFF unless exactly "true".
 */
export function isLearnerLifecycleNudgesEnabled(): boolean {
  return process.env.CARSI_LEARNER_LIFECYCLE_NUDGES_ENABLED !== 'false';
}

export function isLearnerLifecycleEmailsEnabled(): boolean {
  return (
    isLearnerLifecycleNudgesEnabled() &&
    process.env.CARSI_LEARNER_LIFECYCLE_EMAILS_ENABLED === 'true'
  );
}