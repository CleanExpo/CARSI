import type { SessionClaims } from '@/lib/auth/session-jwt';
import { getEntitlements } from '@/lib/server/entitlements';
import {
  getLearnerDashboardSummary,
  getResumeSnapshotForStudent,
  type LearnerDashboardSummary,
  type ResumeSnapshot,
} from '@/lib/server/learner-dashboard-data';
import { getLearnerLearningJourney } from '@/lib/server/learner-learning-journey';
import { getDashboardCourseListItemsFromDatabase } from '@/lib/server/public-courses-list';
import { getRenewalSummaryForStudent } from '@/lib/server/renewal-summary';
import type { LearnerLearningJourneyPayload } from '@/types/learner-learning-journey';
import type { RenewalCourseSuggestion, RenewalSummaryPayload } from '@/types/renewal';

export type AnnualMemberDashboardData = {
  claims: SessionClaims;
  user: { fullName: string | null; email: string | null };
  membership: {
    reason: string;
    status: string | null;
    currentPeriodEnd: Date | null;
    cancelAtPeriodEnd: boolean;
    memberSince: Date;
  };
  cataloguePublishedCount: number;
  summary: LearnerDashboardSummary | null;
  resume: ResumeSnapshot | null;
  renewal: RenewalSummaryPayload | null;
  recommendations: RenewalCourseSuggestion[];
  learningJourney: LearnerLearningJourneyPayload | null;
  enrollmentsFailed: boolean;
};

export async function loadAnnualMemberDashboard(
  userId: string,
  claims: SessionClaims,
): Promise<AnnualMemberDashboardData | null> {
  if (!process.env.DATABASE_URL?.trim()) {
    return null;
  }

  const { prisma } = await import('@/lib/prisma');
  const ent = await getEntitlements(userId);
  if (!ent.hasActiveMembership) {
    return null;
  }

  const sub = await prisma.lmsSubscription.findUnique({
    where: { userId },
    select: {
      status: true,
      currentPeriodEnd: true,
      cancelAtPeriodEnd: true,
      createdAt: true,
    },
  });

  const user = await prisma.lmsUser.findUnique({
    where: { id: userId },
    select: { fullName: true, email: true },
  });

  const [summary, resume, renewal, learningJourney, courses] = await Promise.all([
    getLearnerDashboardSummary(userId),
    getResumeSnapshotForStudent(userId),
    getRenewalSummaryForStudent(userId).catch(() => null),
    getLearnerLearningJourney(userId).catch(() => null),
    getDashboardCourseListItemsFromDatabase({ status: 'published', role: claims.role }),
  ]);

  const recommendations = renewal?.suggested_courses ?? [];

  return {
    claims,
    user: { fullName: user?.fullName ?? null, email: user?.email ?? null },
    membership: {
      reason: ent.reason,
      status: ent.status,
      currentPeriodEnd: ent.currentPeriodEnd,
      cancelAtPeriodEnd: ent.cancelAtPeriodEnd,
      memberSince: sub?.createdAt ?? new Date(),
    },
    cataloguePublishedCount: courses.length,
    summary,
    resume,
    renewal,
    recommendations,
    learningJourney,
    enrollmentsFailed: summary === null,
  };
}