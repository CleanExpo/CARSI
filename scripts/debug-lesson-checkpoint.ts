import 'dotenv/config';

const lessonId = process.argv[2] ?? 'f87eb5c7-0b4e-4346-b731-fe17590ed43b';

async function main() {
  const jwtLen = process.env.JWT_SECRET?.trim().length ?? 0;
  console.log(
    'JWT_SECRET length:',
    jwtLen,
    jwtLen >= 32
      ? '(ok)'
      : process.env.NODE_ENV === 'production'
        ? '(TOO SHORT — checkpoint 503 in production)'
        : '(short — ok in dev after checkpoint/auth alignment)'
  );
  console.log('DATABASE_URL:', process.env.DATABASE_URL?.trim() ? 'set' : 'MISSING');

  const { prisma } = await import('../src/lib/prisma');
  const lesson = await prisma.lmsLesson.findUnique({
    where: { id: lessonId },
    select: {
      id: true,
      title: true,
      contentType: true,
      contentBody: true,
      resources: true,
      module: { select: { courseId: true, course: { select: { slug: true, title: true } } } },
    },
  });
  if (!lesson) {
    console.log('Lesson not found');
    process.exit(1);
  }
  console.log('\nLesson:', lesson.title);
  console.log('  content_type:', lesson.contentType);
  console.log('  course:', lesson.module.course.slug);
  console.log('  content_body prefix:', (lesson.contentBody ?? '').slice(0, 80));

  if (lesson.contentType === 'quiz' && lesson.contentBody?.trim()) {
    const quizId = lesson.contentBody.trim();
    const quiz = await prisma.lmsQuiz.findUnique({
      where: { id: quizId },
      include: { questions: { orderBy: { orderIndex: 'asc' } } },
    });
    if (!quiz) {
      console.log('\nQuiz missing for content_body id:', quizId);
    } else {
      console.log('\nQuiz:', quiz.title);
      console.log('  courseId match:', quiz.courseId === lesson.module.courseId);
      console.log(
        '  pass_percentage:',
        quiz.passPercentage,
        'attempts_allowed:',
        quiz.attemptsAllowed
      );
      console.log('  questions:', quiz.questions.length);
      if (quiz.questions.length === 0) {
        console.log(
          '  >>> CHECKPOINT 503 LIKELY: quiz lessons need at least one valid question row'
        );
      }
      for (const q of quiz.questions.slice(0, 3)) {
        const opts = q.options;
        console.log(
          '  -',
          q.questionText.slice(0, 40),
          'opts:',
          Array.isArray(opts) ? opts.length : typeof opts,
          'correct:',
          q.correctIndex
        );
      }
    }
  }

  const { getLessonCheckpoint } = await import('../src/lib/server/lesson-checkpoint');
  const studentId = process.argv[3];
  if (studentId) {
    try {
      const result = await getLessonCheckpoint(studentId, lessonId);
      console.log('\ngetLessonCheckpoint OK, revision', result.revision);
    } catch (e) {
      console.log('\ngetLessonCheckpoint error:', e);
    }
  } else {
    const enrollments = await prisma.lmsEnrollment.findMany({
      where: { courseId: lesson.module.courseId },
      select: { studentId: true, status: true, student: { select: { email: true } } },
      take: 10,
    });
    console.log('\nEnrollments on course:', enrollments.length);
    for (const e of enrollments) {
      console.log(`  ${e.student.email} status=${e.status}`);
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
