/**
 * The coach's side of a member's onboarding: book and complete sessions, review the assessment,
 * approve the growth plan. The member portal reads all three, and until now nothing but the
 * partner demo seed wrote them, so a paying member could never leave the onboarding checklist.
 */
import { DEFAULT_COACHING_COACH } from '@/lib/coaching-portal/coach-routing';
import { getCoachingChapter } from '@/lib/coaching-portal/coaching-chapters';
import { parseSessionDecisions } from '@/lib/coaching-portal/session-receipt';
import { prisma } from '@/lib/prisma';
import { decideCoachingPortalEntitlement } from '@/lib/server/carsi-coaching-entitlement';
import {
  emailMemberAboutSession,
  type SessionEmailKind,
} from '@/lib/server/carsi-coaching-session-emails';
import { isCoachingMember } from '@/lib/server/carsi-coaching-learning-path';
import { isUuidParam } from '@/lib/server/uuid-param';

/** `emailed` is set when the change is one the member is told about by email. */
export type DeliveryResult = { ok: true; emailed?: boolean } | { ok: false; detail: string };

const NOT_A_MEMBER: DeliveryResult = { ok: false, detail: 'Not a coaching member.' };
const MIN_MINUTES = 15;
const MAX_MINUTES = 240;
const MAX_TEXT = 4000;
const MAX_DECISIONS = 20;

const fail = (detail: string): { ok: false; detail: string } => ({ ok: false, detail });

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** An instant with an explicit zone. A bare local time is refused: the server cannot know whose. */
function instant(value: unknown): Date | null {
  const raw = text(value);
  if (!/T.*(Z|[+-]\d{2}:\d{2})$/.test(raw)) return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

export type SessionBookingInput = {
  scheduledAt?: unknown;
  durationMinutes?: unknown;
  meetingUrl?: unknown;
};

type Booking = { scheduledAt: Date; durationMinutes: number; meetingUrl: string | null };

/** PURE. The meeting link is rendered as an href in the member portal, so only https passes. */
export function parseSessionBooking(
  input: SessionBookingInput,
  now: Date = new Date()
): { ok: true; booking: Booking } | { ok: false; detail: string } {
  const scheduledAt = instant(input.scheduledAt);
  if (!scheduledAt) return fail('Choose a date and time for the session.');
  if (scheduledAt <= now) return fail('Choose a time in the future.');

  const durationMinutes = input.durationMinutes === undefined ? 60 : Number(input.durationMinutes);
  if (
    !Number.isInteger(durationMinutes) ||
    durationMinutes < MIN_MINUTES ||
    durationMinutes > MAX_MINUTES
  ) {
    return fail(`Session length must be ${MIN_MINUTES} to ${MAX_MINUTES} minutes.`);
  }

  const rawUrl = text(input.meetingUrl);
  if (rawUrl) {
    let protocol = '';
    try {
      protocol = new URL(rawUrl).protocol;
    } catch {
      // Not a URL: refused below.
    }
    if (protocol !== 'https:' || rawUrl.length > 500) {
      return fail('The meeting link must be a full https:// address.');
    }
  }
  return { ok: true, booking: { scheduledAt, durationMinutes, meetingUrl: rawUrl || null } };
}

/** Book a session. Only for a member whose coaching is active: it is part of what they pay for. */
export async function bookCoachingSession(
  userId: string,
  input: SessionBookingInput
): Promise<DeliveryResult> {
  const [subscription, profile] = await Promise.all([
    prisma.carsiCoachingMonthlySubscription.findUnique({
      where: { userId },
      select: { status: true, currentPeriodEnd: true },
    }),
    prisma.carsiCoachingBusinessProfile.findUnique({
      where: { userId },
      select: { chapterSlug: true },
    }),
  ]);
  if (!subscription) return NOT_A_MEMBER;
  if (!decideCoachingPortalEntitlement(subscription).entitled) {
    return fail('This member’s coaching subscription is not active.');
  }

  const parsed = parseSessionBooking(input);
  if (!parsed.ok) return parsed;

  // A double-click or a retry must not leave the member with the same session twice.
  const duplicate = await prisma.carsiCoachingSession.findFirst({
    where: { userId, status: 'scheduled', scheduledAt: parsed.booking.scheduledAt },
    select: { id: true },
  });
  if (duplicate) return fail('This member already has a session at that time.');

  const chapter = profile?.chapterSlug ? getCoachingChapter(profile.chapterSlug) : null;
  const session = await prisma.carsiCoachingSession.create({
    data: {
      userId,
      ...parsed.booking,
      coachName: chapter?.coachDisplayName ?? DEFAULT_COACHING_COACH.displayName,
    },
    select: { id: true },
  });
  return { ok: true, emailed: await emailMemberAboutSession(userId, session.id, 'booked') };
}

/**
 * Change a session that is still `scheduled`. Matching on member, id and status in one UPDATE
 * means a completed or cancelled session is never rewritten, and one member's session can never
 * be changed from another member's page.
 */
async function updateScheduled(
  userId: string,
  sessionId: unknown,
  data: Parameters<typeof prisma.carsiCoachingSession.updateMany>[0]['data'],
  kind: SessionEmailKind
): Promise<DeliveryResult> {
  const id = text(sessionId);
  if (!isUuidParam(id)) return fail('Session not found.');
  const { count } = await prisma.carsiCoachingSession.updateMany({
    where: { id, userId, status: 'scheduled' },
    data,
  });
  if (count !== 1) return fail('Only a scheduled session can be changed.');
  return { ok: true, emailed: await emailMemberAboutSession(userId, id, kind) };
}

export async function rescheduleCoachingSession(
  userId: string,
  sessionId: unknown,
  input: SessionBookingInput
): Promise<DeliveryResult> {
  const parsed = parseSessionBooking(input);
  if (!parsed.ok) return parsed;
  return updateScheduled(userId, sessionId, parsed.booking, 'changed');
}

export async function cancelCoachingSession(
  userId: string,
  sessionId: unknown
): Promise<DeliveryResult> {
  return updateScheduled(userId, sessionId, { status: 'cancelled' }, 'cancelled');
}

/** Finish a session with the summary and decisions the member sees as their session receipt. */
export async function completeCoachingSession(
  userId: string,
  sessionId: unknown,
  input: { summary?: unknown; decisions?: unknown; followUpAt?: unknown }
): Promise<DeliveryResult> {
  const customerSummary = text(input.summary);
  if (!customerSummary) return fail('Write a short summary for the member.');
  if (customerSummary.length > MAX_TEXT) return fail('The summary is too long.');

  const decisions = (Array.isArray(input.decisions) ? input.decisions : [])
    .map(text)
    .filter(Boolean);
  if (decisions.length > MAX_DECISIONS || decisions.some((d) => d.length > 500)) {
    return fail(`Keep to ${MAX_DECISIONS} decisions of 500 characters each.`);
  }

  const followUpAt = text(input.followUpAt) ? instant(input.followUpAt) : null;
  if (text(input.followUpAt) && !followUpAt) return fail('The follow-up date is not valid.');

  return updateScheduled(
    userId,
    sessionId,
    {
      status: 'completed',
      customerSummary,
      decisionsJson: JSON.stringify(decisions),
      followUpAt,
    },
    'completed'
  );
}

/** Mark the submitted assessment reviewed, with the feedback the member will read. */
export async function reviewCoachingAssessment(
  userId: string,
  input: { feedback?: unknown }
): Promise<DeliveryResult> {
  if (!(await isCoachingMember(userId))) return NOT_A_MEMBER;
  const feedback = text(input.feedback);
  if (!feedback) return fail('Write feedback for the member.');
  if (feedback.length > MAX_TEXT) return fail('The feedback is too long.');

  // The same row the member portal reads: their latest submission.
  const latest = await prisma.carsiCoachingAssessment.findFirst({
    where: { userId, status: { in: ['submitted', 'reviewed'] } },
    orderBy: { submittedAt: 'desc' },
    select: { id: true },
  });
  if (!latest) return fail('This member has not submitted an assessment yet.');

  await prisma.carsiCoachingAssessment.update({
    where: { id: latest.id },
    data: { status: 'reviewed', reviewedAt: new Date(), customerVisibleFeedback: feedback },
  });
  return { ok: true };
}

/** Approve (or edit an approved) growth plan. The member sees the plan only once approved. */
export async function approveCoachingGrowthPlan(
  userId: string,
  input: { focusTitle?: unknown; focusDescription?: unknown }
): Promise<DeliveryResult> {
  if (!(await isCoachingMember(userId))) return NOT_A_MEMBER;
  const focusTitle = text(input.focusTitle);
  const focusDescription = text(input.focusDescription);
  if (!focusTitle) return fail('Give the plan a focus.');
  if (focusTitle.length > 500 || focusDescription.length > MAX_TEXT) {
    return fail('The plan text is too long.');
  }

  const data = {
    status: 'approved',
    focusTitle,
    focusDescription: focusDescription || null,
    approvedAt: new Date(),
  };
  await prisma.carsiCoachingGrowthPlan.upsert({
    where: { userId },
    create: { userId, ...data },
    update: data,
  });
  return { ok: true };
}

/** What the coach needs on screen to do the above. */
export async function getCoachingMemberDelivery(userId: string) {
  const [assessment, sessions] = await Promise.all([
    prisma.carsiCoachingAssessment.findFirst({
      where: { userId, status: { in: ['submitted', 'reviewed'] } },
      orderBy: { submittedAt: 'desc' },
      select: { status: true, submittedAt: true, customerVisibleFeedback: true },
    }),
    prisma.carsiCoachingSession.findMany({
      where: { userId },
      orderBy: { scheduledAt: 'desc' },
      take: 20,
    }),
  ]);
  return {
    assessment: assessment
      ? {
          status: assessment.status,
          submittedAt: assessment.submittedAt?.toISOString() ?? null,
          feedback: assessment.customerVisibleFeedback,
        }
      : null,
    sessions: sessions.map((s) => ({
      id: s.id,
      scheduledAt: s.scheduledAt.toISOString(),
      durationMinutes: s.durationMinutes,
      coachName: s.coachName,
      meetingUrl: s.meetingUrl,
      status: s.status,
      summary: s.customerSummary,
      decisions: parseSessionDecisions(s.decisionsJson),
    })),
  };
}

export type CoachingMemberDelivery = Awaited<ReturnType<typeof getCoachingMemberDelivery>>;
