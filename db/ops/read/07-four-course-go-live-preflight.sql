-- CARSI · 07 · READ-ONLY · Preflight before seeding the four-course release set (Dec 2026)
-- Database: DigitalOcean managed Postgres "carsi-db". Changes nothing.
-- Run via Actions → DB ops → production-db approval, or paste in TablePlus after review.
-- Same interpretation as docs/runbooks/course-go-live.md step 1 and db/ops/read/04-water-go-live-preflight.sql.

SELECT c.slug, c.title, c.status, c.is_published, c.price_aud,
       (SELECT count(*) FROM lms_enrollments e WHERE e.course_id = c.id) AS enrolments,
       (SELECT count(*) FROM lms_lesson_progress p
          JOIN lms_lessons l ON l.id = p.lesson_id
          JOIN lms_modules m ON m.id = l.module_id
         WHERE m.course_id = c.id)                                  AS progress_rows
FROM lms_courses c
WHERE c.slug IN (
  'level-2-mould-remediation-30ee3492',
  'carpet-cleaning-fundamentals',
  'psychrometry-building-science-for-drying',
  'asthma-and-allergy-course'
)
ORDER BY c.slug;

-- progress_rows > 0 → STOP. Send enrolments and progress_rows to Phill for written OK before --apply.