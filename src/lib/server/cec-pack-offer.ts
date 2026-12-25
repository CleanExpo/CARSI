import type { CecPack } from '@/lib/cec-pack/pack';
import { CEC_PACK_MIN_APPROVAL_DAYS, CEC_PACK_PRICE_TOLERANCE_CENTS } from '@/lib/cec-pack/pack';
import { prisma } from '@/lib/prisma';
import { getCurrentCecApproval } from '@/lib/seed/cec-approvals';
import { lmsPublishedCourseWhere } from '@/lib/server/public-courses-list';

export type CecPackClass = {
  slug: string;
  title: string;
  shortDescription: string | null;
  category: string | null;
  /** Read from the approvals register, never typed in. */
  resolvedCecHours: number;
  /** ISO date the IICRC approval ends. The class must be finished before it. */
  approvalExpiresAt: string;
};

export type CecPackOffer =
  | {
      available: true;
      classes: CecPackClass[];
      courseIds: string[];
      totalCents: number;
      totalCecs: number;
      firstExpiry: string;
    }
  | { available: false; reason: string };

const DAY_MS = 86_400_000;

/**
 * Whether the pack may be sold right now, and exactly what is in it. Fails closed: the pack is
 * whole or it is not offered. Every class must be published, not free, have a
 * knowledge check to pass, hold its own IICRC approval
 * with enough time left to finish it, and the credits and prices must add up to what the pack says.
 */
export async function getCecPackOffer(
  pack: CecPack,
  now: Date = new Date()
): Promise<CecPackOffer> {
  const no = (reason: string): CecPackOffer => ({ available: false, reason });
  const rows = await prisma.lmsCourse.findMany({
    where: { ...lmsPublishedCourseWhere, slug: { in: [...pack.courseSlugs] } },
    select: {
      id: true,
      slug: true,
      title: true,
      shortDescription: true,
      category: true,
      priceAud: true,
      isFree: true,
      quizzes: { select: { _count: { select: { questions: true } } } },
    },
  });
  const bySlug = new Map(rows.map((r) => [r.slug, r]));
  const classes: CecPackClass[] = [];
  const courseIds: string[] = [];
  let sumCents = 0;
  for (const slug of pack.courseSlugs) {
    const course = bySlug.get(slug);
    if (!course) return no(`not published: ${slug}`);
    const approval = getCurrentCecApproval(slug, now);
    if (!approval?.approvedHours || !approval.expiresAt) return no(`no current approval: ${slug}`);
    if (Date.parse(approval.expiresAt) - now.getTime() < CEC_PACK_MIN_APPROVAL_DAYS * DAY_MS) {
      return no(`approval ends too soon: ${slug}`);
    }
    // The page promises one, and a CEC class with nothing to pass can never be completed
    // (enrollment-service.ts).
    // Every quiz must be passed, so one with no questions blocks it just the same.
    if (course.quizzes.length === 0 || course.quizzes.some((q) => q._count.questions === 0)) {
      return no(`no knowledge check: ${slug}`);
    }
    const cents = Math.round(Number(course.priceAud) * 100);
    if (course.isFree || !Number.isFinite(cents) || cents <= 0) return no(`no price: ${slug}`);
    sumCents += cents;
    courseIds.push(course.id);
    classes.push({
      slug,
      title: course.title,
      shortDescription: course.shortDescription,
      category: course.category,
      resolvedCecHours: approval.approvedHours,
      approvalExpiresAt: approval.expiresAt,
    });
  }
  const totalCecs = classes.reduce((sum, c) => sum + c.resolvedCecHours, 0);
  if (totalCecs !== pack.credits) return no(`credits add up to ${totalCecs}, not ${pack.credits}`);
  if (Math.abs(sumCents - pack.priceCents) > CEC_PACK_PRICE_TOLERANCE_CENTS) {
    return no(`class prices add up to ${sumCents}, not ${pack.priceCents}`);
  }
  const firstExpiry = classes.map((c) => c.approvalExpiresAt).sort()[0]!;
  return {
    available: true,
    classes,
    courseIds,
    totalCents: pack.priceCents,
    totalCecs,
    firstExpiry,
  };
}
