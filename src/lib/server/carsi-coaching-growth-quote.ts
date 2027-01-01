import type { SessionClaims } from '@/lib/auth/session-jwt';
import { findGrowthServiceById } from '@/lib/coaching-portal/growth-services';
import { carsiCoachingPortalPath } from '@/lib/marketing/carsi-coaching-program';
import { prisma } from '@/lib/prisma';
import { getAppOrigin } from '@/lib/server/app-url';
import { COACHING_TEXT_MAX } from '@/lib/server/carsi-coaching-input';
import { getCarsiCoachingMonthlyNotifyRecipients } from '@/lib/server/carsi-coaching-monthly-notify';
import { trySendEmail } from '@/lib/server/carsi-coaching-email';
import {
  renderCoachingGrowthQuoteCoachEmail,
  renderCoachingGrowthQuoteMemberEmail,
} from '@/lib/server/email-templates';

const MIN_MESSAGE = 10;

export async function submitCoachingGrowthQuoteRequest(
  claims: SessionClaims,
  input: { serviceId: string; message: string }
): Promise<{ ok: true } | { ok: false; code: 'invalid' | 'not_sent'; detail: string }> {
  const match = findGrowthServiceById(input.serviceId);
  if (!match) {
    return { ok: false, code: 'invalid', detail: 'Unknown service.' };
  }

  const message = input.message.trim();
  if (message.length < MIN_MESSAGE) {
    return {
      ok: false,
      code: 'invalid',
      detail: `Please add a short note (${MIN_MESSAGE}+ characters) so we can quote accurately.`,
    };
  }
  if (message.length > COACHING_TEXT_MAX) {
    return {
      ok: false,
      code: 'invalid',
      detail: `Please keep your note under ${COACHING_TEXT_MAX} characters.`,
    };
  }

  const profile = await prisma.carsiCoachingBusinessProfile.findUnique({
    where: { userId: claims.sub },
    select: { businessName: true },
  });

  const memberName = claims.full_name?.trim() || claims.email;
  const businessName = profile?.businessName?.trim() || memberName;
  const appOrigin = getAppOrigin();
  const portalUrl = `${appOrigin.replace(/\/$/, '')}${carsiCoachingPortalPath}/services`;

  const coachEmail = renderCoachingGrowthQuoteCoachEmail({
    appOrigin,
    businessName,
    memberName,
    memberEmail: claims.email,
    categoryTitle: match.category.title,
    serviceTitle: match.item.title,
    rateLabel: match.item.rateLabel,
    message,
    portalUrl,
  });

  // The email is the only record of this request, so if it did not go out the member must know.
  const sent = await trySendEmail('growth-quote-coach', {
    to: getCarsiCoachingMonthlyNotifyRecipients(),
    subject: `[CARSI Growth] Quote request — ${match.item.title} — ${businessName}`,
    html: coachEmail.html,
    text: coachEmail.text,
    replyTo: claims.email,
  });
  if (!sent) {
    return {
      ok: false,
      code: 'not_sent',
      detail: 'We could not send your request. Please try again, or email support@carsi.com.au.',
    };
  }

  const memberEmail = renderCoachingGrowthQuoteMemberEmail({
    appOrigin,
    name: memberName.split(/\s+/)[0] || 'there',
    serviceTitle: match.item.title,
    rateLabel: match.item.rateLabel,
    portalUrl,
  });

  await trySendEmail('growth-quote-member', {
    to: [claims.email],
    subject: `Quote request received — ${match.item.title}`,
    html: memberEmail.html,
    text: memberEmail.text,
  });

  return { ok: true };
}
