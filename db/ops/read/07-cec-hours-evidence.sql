-- CARSI · 07 · READ-ONLY · Hours evidence for classes that carry an IICRC CEC (GP-834)
-- Database: DigitalOcean managed Postgres "carsi-db". Changes nothing. No learner data.
--
-- Why: live class pages show a 0.5h duration beside 1 IICRC CEC hour (seen on
-- /courses/introduction-to-digital-moisture-mapping, 25/12/2026). The seed catalogue and
-- data/seed/cec-approvals.json both say 1 hour. Founder ruling 14/12/2026: one hour of learning
-- earns one CEC, and a mismatch is corrected course by course from evidence, never by editing
-- the displayed number. This reads the stored figures so the evidence can be written up.
--
-- Scope: the 14 classes in the CARSI Renewal Pack (draft PR #1544), plus every other published
-- class whose stored duration is under one hour.

SELECT c.slug, c.status, c.is_published, c.is_free, c.price_aud,
       c.duration_hours, c.cec_hours, c.created_at, c.updated_at,
       (SELECT count(*) FROM lms_modules m WHERE m.course_id = c.id)            AS modules,
       (SELECT count(*) FROM lms_lessons l
          JOIN lms_modules m ON m.id = l.module_id
         WHERE m.course_id = c.id)                                              AS lessons,
       (SELECT count(*) FROM lms_lessons l
          JOIN lms_modules m ON m.id = l.module_id
         WHERE m.course_id = c.id AND l.duration_minutes IS NOT NULL)           AS lessons_with_minutes,
       (SELECT coalesce(sum(l.duration_minutes), 0) FROM lms_lessons l
          JOIN lms_modules m ON m.id = l.module_id
         WHERE m.course_id = c.id)                                              AS authored_minutes,
       (SELECT count(*) FROM lms_lessons l
          JOIN lms_modules m ON m.id = l.module_id
         WHERE m.course_id = c.id AND lower(l.content_type) = 'video')          AS video_lessons,
       (SELECT count(*) FROM lms_quizzes q WHERE q.course_id = c.id)            AS quizzes
FROM lms_courses c
WHERE c.is_published = true
  AND (c.duration_hours < 1
       OR c.slug IN (
         'introduction-to-psychrometry-science-and-calculations',
         'introduction-to-digital-moisture-mapping',
         'introduction-to-advanced-structural-drying-concepts',
         'introduction-to-controlled-environment-drying-methods',
         'introduction-to-forensic-investigations-for-water-losses',
         'introduction-to-consulting-for-complex-water-losses',
         'introduction-to-project-management-for-water-losses',
         'introduction-to-smoke-and-soot-damage-restoration',
         'introduction-to-applied-microbial-remediation',
         'introduction-to-iaq-and-mould-understanding-airborne-spread-and-containment',
         'introduction-to-improving-indoor-air-quality-after-water-damage',
         'introduction-to-air-quality-fundamentals',
         'introduction-to-monitoring-air-quality-on-the-job-site',
         'introduction-to-creating-a-clean-air-environment-best-practices-for-final-cleara'))
ORDER BY c.duration_hours, c.slug;

-- How the lessons of those classes are stored, by type. Counts only.
SELECT c.slug, l.content_type, count(*) AS lessons,
       coalesce(sum(l.duration_minutes), 0) AS authored_minutes
FROM lms_lessons l
  JOIN lms_modules m ON m.id = l.module_id
  JOIN lms_courses c ON c.id = m.course_id
WHERE c.is_published = true AND c.duration_hours < 1
GROUP BY c.slug, l.content_type
ORDER BY c.slug, l.content_type;

-- What it means:
--   duration_hours = 0.5 with cec_hours = 1  -> the stored duration disagrees with the approval.
--   lessons_with_minutes = 0                 -> no authored lesson lengths are stored; the real
--                                               learning time must be measured from the lessons
--                                               themselves before anything is corrected.
--   authored_minutes >= 60                   -> the stored 0.5 is a data error for that class.
--   authored_minutes < 60                    -> bring the class to Phill; change nothing.
-- updated_at shows when each row last changed, which helps find where the 0.5 was written.
