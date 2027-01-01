/**
 * Two loads of one new quiz id for two different courses, on a REAL PostgreSQL. The second load
 * checks the owner before the first has saved, so only the write itself can catch it.
 *
 * Runs in CI's E2E job (`npm run test:pg`) against a disposable loopback database; locally it skips.
 */
import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { pgSuiteTarget } from '@/test-utils/pg-disposable';

const { runnable, refusal } = pgSuiteTarget(process.env);

if (!runnable) {
  describe('two quiz loads at once (real PostgreSQL)', () => {
    if (refusal) {
      it('refuses: needs a disposable loopback DATABASE_URL (CARSI_PG_DISPOSABLE=1)', () => {
        throw new Error(refusal);
      });
    } else it.skip('runs in CI (E2E job, `npm run test:pg`): no local DATABASE_URL here', () => {});
  });
}

describe.runIf(runnable)('two quiz loads at once (real PostgreSQL)', () => {
  let prisma: typeof import('@/lib/prisma').prisma;
  let carry: typeof import('./quiz-explanation-carry');
  const instructor = randomUUID();
  const [first, second, quizId] = [randomUUID(), randomUUID(), randomUUID()];
  const settings = (title: string) => ({ title, passPercentage: 80, attemptsAllowed: 3 });

  beforeAll(async () => {
    ({ prisma } = await import('@/lib/prisma'));
    carry = await import('./quiz-explanation-carry');
    await prisma.lmsUser.create({
      data: {
        id: instructor,
        email: `${instructor}@example.com`,
        fullName: 'Test',
        hashedPassword: 'x',
      },
    });
    for (const id of [first, second]) {
      await prisma.lmsCourse.create({
        data: {
          id,
          slug: `race-${id}`,
          title: 'Race',
          status: 'draft',
          instructorId: instructor,
          priceAud: 0,
        },
      });
    }
  });
  afterAll(async () => {
    await prisma.lmsCourse.deleteMany({ where: { id: { in: [first, second] } } });
    await prisma.lmsUser.deleteMany({ where: { id: instructor } });
    await prisma.$disconnect();
  });

  it('the second load is refused and the first keeps its quiz', async () => {
    let checked!: () => void;
    const secondHasChecked = new Promise<void>((resolve) => (checked = resolve));
    let saved!: () => void;
    const firstHasSaved = new Promise<void>((resolve) => (saved = resolve));

    const late = prisma.$transaction(async (tx) => {
      expect(await tx.lmsQuiz.findUnique({ where: { id: quizId } })).toBeNull();
      checked();
      await firstHasSaved;
      const quiz = { create: settings('Second'), update: settings('Second') };
      await carry.writeOwnedQuiz(tx, { id: quizId, courseId: second, ...quiz });
    });
    const refused = expect(late).rejects.toBeInstanceOf(carry.QuizOwnerError);
    await secondHasChecked;
    await prisma.$transaction((tx) =>
      carry.writeOwnedQuiz(tx, {
        id: quizId,
        courseId: first,
        create: settings('First'),
        update: settings('First'),
      })
    );
    saved();
    await refused;
    expect(await prisma.lmsQuiz.findUnique({ where: { id: quizId } })).toMatchObject({
      courseId: first,
      title: 'First',
    });
  });
});
