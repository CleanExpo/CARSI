-- CARSI · 22 · CHANGES DATA · Take one course out of the catalogue while it is rewritten
-- Database: DigitalOcean managed Postgres "carsi-db".
-- Course: introduction-to-drying-transportation-and-vehicles. Founder decision, 27/12/2026.
-- Sets that one course to draft, the same change the admin "unpublish" button makes. New people can no longer
-- find it, enrol in it or buy it. People already enrolled keep their access, progress and certificates: the
-- learner pages check the enrolment, not whether the course is published.
-- To put it back: approve and publish it in the admin course editor. That runs the publish gate and records who
-- approved the exact lessons going live. There is no undo file on purpose: SQL that sets a course to published
-- skips that gate, and could put lessons live that nobody has approved. The gate may refuse the old lessons.
-- Does not depend on the lesson wording files, so it can run before or after any of them.
-- Changes only status, is_published and updated_at on one lms_courses row. If the course is not there exactly
-- once and published, the run stops and saves nothing, including a second run.
DO $do$
DECLARE
  changed integer;
BEGIN
  UPDATE lms_courses
    SET status = 'draft', is_published = false, updated_at = now()
    WHERE id = '34389422-ef07-4c24-af65-54e80476627b'::uuid
      AND slug = 'introduction-to-drying-transportation-and-vehicles'
      AND lower(status) = 'published';
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 1 THEN
    RAISE EXCEPTION 'Stopped: matched % published courses, expected 1. Nothing was saved.', changed;
  END IF;
  RAISE NOTICE 'Vehicles course: taken out of the catalogue.';
END $do$;
