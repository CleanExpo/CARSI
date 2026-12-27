-- CARSI · 23 · CHANGES DATA · Undo 22: put the vehicles course back in the catalogue as it was
-- Database: DigitalOcean managed Postgres "carsi-db".
-- Use this only to reverse file 22 before any lesson is rewritten. Rewritten lessons go live through the
-- normal review, approval and publish steps in the admin, never through this file.
-- Stops and saves nothing unless the course is there exactly once as a draft and all five old lessons are still
-- in it. The old lessons are recognised by the words "healthcare facilities", which every one of them uses.
DO $do$
DECLARE
  changed integer;
  unchanged integer;
BEGIN
  SELECT count(*) INTO unchanged
    FROM lms_lessons l
    JOIN lms_modules m ON m.id = l.module_id
    WHERE m.course_id = '34389422-ef07-4c24-af65-54e80476627b'::uuid
      AND l.content_body ILIKE '%healthcare facilit%';
  IF unchanged <> 5 THEN
    RAISE EXCEPTION 'Stopped: % of the 5 old lessons are still there. Publish through the admin instead. Nothing was saved.', unchanged;
  END IF;
  UPDATE lms_courses
    SET status = 'published', is_published = true, updated_at = now()
    WHERE id = '34389422-ef07-4c24-af65-54e80476627b'::uuid
      AND slug = 'introduction-to-drying-transportation-and-vehicles'
      AND status = 'draft';
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 1 THEN
    RAISE EXCEPTION 'Stopped: matched % draft courses, expected 1. Nothing was saved.', changed;
  END IF;
  RAISE NOTICE 'Vehicles course: back in the catalogue.';
END $do$;
