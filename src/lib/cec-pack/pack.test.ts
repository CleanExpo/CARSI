import { afterEach, describe, expect, it, vi } from 'vitest';

const findMany = vi.hoisted(() => vi.fn());
vi.mock('@/lib/prisma', () => ({ prisma: { lmsCourse: { findMany } } }));

import { cecPackFromSession, currentCecPack } from '@/lib/cec-pack/pack';
import { getCurrentCecApproval } from '@/lib/seed/cec-approvals';
import { isCecRenewalPackEnabled } from '@/lib/server/cec-pack-flag';
import { getCecPackOffer } from '@/lib/server/cec-pack-offer';

const pack = currentCecPack();
const NOW = new Date('2026-12-22T00:00:00Z');
const rows = () =>
  pack.courseSlugs.map((slug, i) => ({
    id: `id-${i}`,
    slug,
    title: slug,
    shortDescription: null,
    category: null,
    priceAud: 29,
    isFree: false,
    quizzes: [{ _count: { questions: 5 } }],
  }));

afterEach(() => vi.unstubAllEnvs());

describe('CARSI Renewal Pack', () => {
  it('is off unless it is switched on', () => {
    vi.stubEnv('CEC_RENEWAL_PACK_ENABLED', '');
    expect(isCecRenewalPackEnabled()).toBe(false);
    vi.stubEnv('CEC_RENEWAL_PACK_ENABLED', 'yes please');
    expect(isCecRenewalPackEnabled()).toBe(false);
    vi.stubEnv('CEC_RENEWAL_PACK_ENABLED', 'true');
    expect(isCecRenewalPackEnabled()).toBe(true);
  });

  it('holds 14 different classes, each with its own approval that outlives January 2027', () => {
    expect(new Set(pack.courseSlugs).size).toBe(14);
    for (const slug of pack.courseSlugs) {
      const approval = getCurrentCecApproval(slug, NOW);
      expect(approval?.approvedHours, slug).toBe(1);
      expect(Date.parse(approval!.expiresAt!), slug).toBeGreaterThan(Date.parse('2027-02-01'));
    }
  });

  it('is offered at $406 with the credits read from the approvals', async () => {
    findMany.mockResolvedValue(rows());
    const offer = await getCecPackOffer(pack, NOW);
    expect(offer).toMatchObject({ available: true, totalCents: 40600, totalCecs: 14 });
  });

  it('comes off sale by itself: class missing, free, repriced, or approval ending soon', async () => {
    const refused = async (change: (r: ReturnType<typeof rows>) => unknown[], now = NOW) => {
      findMany.mockResolvedValue(change(rows()));
      return (await getCecPackOffer(pack, now)).available;
    };
    expect(await refused((r) => r.slice(1))).toBe(false);
    expect(await refused((r) => r.map((c, i) => (i ? c : { ...c, isFree: true })))).toBe(false);
    expect(await refused((r) => r.map((c, i) => (i ? c : { ...c, priceAud: 39 })))).toBe(false);
    // A class with nothing to pass can never be completed, so it must never be sold.
    expect(await refused((r) => r.map((c, i) => (i ? c : { ...c, quizzes: [] })))).toBe(false);
    const withEmptyQuiz = [{ _count: { questions: 5 } }, { _count: { questions: 0 } }];
    expect(
      await refused((r) => r.map((c, i) => (i ? c : { ...c, quizzes: withEmptyQuiz })))
    ).toBe(false);
    // The first approval ends in May 2027: sales stop 60 days before, with no one having to act.
    expect(await refused((r) => r, new Date('2027-03-15T00:00:00Z'))).toBe(false);
  });

  it('knows a pack payment only by its own source and id', () => {
    expect(cecPackFromSession({ source: 'carsi-cec-pack', course_slug: pack.id })).toBe(pack);
    expect(cecPackFromSession({ source: 'something-else', course_slug: pack.id })).toBeNull();
    expect(
      cecPackFromSession({ source: 'carsi-cec-pack', course_slug: 'cec-renewal-pack-99' })
    ).toBeNull();
  });
});
