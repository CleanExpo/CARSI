import { coachingPortalPath } from '@/lib/coaching-portal/coaching-portal-paths';
import { parseSessionDecisions } from '@/lib/coaching-portal/session-receipt';
import { COACHING_EMAIL_TIME_ZONE, formatSessionTime } from '@/lib/coaching-portal/session-time';
import { COACHING_SUPPORT_EMAIL } from '@/lib/coaching-portal/support-contact';
import { prisma } from '@/lib/prisma';
import { getAppOrigin } from '@/lib/server/app-url';
import { trySendEmail } from '@/lib/server/carsi-coaching-email';
import { renderCoachingSessionMemberEmail } from '@/lib/server/email-templates';

export type SessionEmailKind = 'booked' | 'changed' | 'cancelled' | 'completed';

const COPY: Record<SessionEmailKind, { subject: string; title: string; intro: string }> = {
  booked: {
    subject: 'Your coaching session is booked',
    title: 'Your session is booked',
    intro: 'Your Business Coaching session is booked. Here are the details.',
  },
  changed: {
    subject: 'Your coaching session has changed',
    title: 'Your session has changed',
    intro: 'The details of your Business Coaching session have changed. Here is the latest.',
  },
  cancelled: {
    subject: 'Your coaching session is cancelled',
    title: 'Your session is cancelled',
    intro:
      'This Business Coaching session will not go ahead. We will be in touch about a new time.',
  },
  completed: {
    subject: 'Notes from your coaching session',
    title: 'Your session notes are ready',
    intro: 'Here is what you covered and what you decided.',
  },
};

/**
 * Tell the member what just happened to their session. The change is already saved, so this never
 * throws: false means they were not emailed and the admin should let them know.
 */
export async function emailMemberAboutSession(
  userId: string,
  sessionId: string,
  kind: SessionEmailKind
): Promise<boolean> {
  const [user, session] = await Promise.all([
    prisma.lmsUser.findUnique({ where: { id: userId }, select: { email: true, fullName: true } }),
    prisma.carsiCoachingSession.findFirst({ where: { id: sessionId, userId } }),
  ]).catch(() => [null, null] as const);
  if (!user?.email || !session) return false;

  const appOrigin = getAppOrigin().replace(/\/$/, '');
  const live = kind === 'booked' || kind === 'changed';
  const decisions = kind === 'completed' ? parseSessionDecisions(session.decisionsJson) : [];
  const copy = COPY[kind];
  const email = renderCoachingSessionMemberEmail({
    appOrigin,
    name: user.fullName?.trim().split(/\s+/)[0] ?? '',
    title: copy.title,
    intro: copy.intro,
    details: [
      { label: 'When', value: formatSessionTime(session.scheduledAt, COACHING_EMAIL_TIME_ZONE) },
      { label: 'Coach', value: session.coachName },
      ...(live
        ? [
            { label: 'Length', value: `${session.durationMinutes} minutes` },
            {
              label: 'Meeting link',
              value: session.meetingUrl ?? 'We will send this before the session',
            },
          ]
        : []),
    ],
    message:
      kind === 'completed'
        ? [
            session.customerSummary ?? '',
            ...(decisions.length > 0 ? ['', 'Decisions:', ...decisions.map((d) => `• ${d}`)] : []),
          ].join('\n')
        : undefined,
    cta: {
      label: live ? 'View session and add your topics' : 'Open your sessions',
      href: `${appOrigin}${coachingPortalPath('/sessions')}`,
    },
  });

  return trySendEmail(`session-${kind}`, {
    to: user.email,
    subject: `${copy.subject} | CARSI Business Coaching`,
    html: email.html,
    text: email.text,
    replyTo: COACHING_SUPPORT_EMAIL,
  });
}
