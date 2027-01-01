import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/prisma', () => ({ prisma: {} }));

import { courseToAdminDto } from '@/lib/admin/admin-courses-service';
import { CREDIT_HOLD_SLUGS } from '@/lib/seed/credit-hold';

const dto = (slug: string) =>
  courseToAdminDto({
    id: 'c',
    slug,
    title: 'T',
    status: 'draft',
    priceAud: 0,
    meta: null,
    updatedAt: new Date(0),
    modules: [],
    quizzes: [],
  } as never);

describe('the admin screens for a course on credit hold', () => {
  it.each(CREDIT_HOLD_SLUGS)('%s is shown as on hold, with no hours', (slug) => {
    expect(dto(slug)).toMatchObject({
      cecOnHold: true,
      resolvedCecHours: null,
      cecMissing: false,
    });
  });

  it('leaves other approved courses alone', () => {
    expect(dto('introduction-to-porous-materials-drying')).toMatchObject({
      cecOnHold: false,
      resolvedCecHours: '1',
    });
  });
});
