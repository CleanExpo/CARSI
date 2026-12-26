-- CARSI · 12 · CHANGES DATA · Update five statements in the water damage introduction
-- Database: DigitalOcean managed Postgres "carsi-db".
-- Row numbers match the founder's review document. Wording approved by the founder 27/12/2026.
-- Do not run before the founder gives the final go-ahead for the live lessons.
-- Rows 2 and 4: check again before the New Zealand Act's changes start on 1 April 2027.
-- Undo: run db/ops/write/13-revert-water-wording-corrections.sql.
-- Changes only lms_lessons.content_body on 2 lessons of
-- introduction-to-water-damage-restoration. No course hours, credits, quiz,
-- enrolment or learner progress is touched.
-- All-or-nothing: before anything is written, both lessons must belong to that course and hold
-- each old passage exactly once and its replacement not at all. Any other state stops the run and
-- saves nothing, including a second run, so a run that finishes always changed all five passages.
DO $do$
DECLARE
  r record;
  body text;
  has_old integer;
  has_new integer;
  done integer := 0;
BEGIN
  CREATE TEMP TABLE water_wording ON COMMIT DROP AS
    SELECT * FROM (VALUES
      (1, '59d9c142-f68c-4580-abe9-3dfccf49fd85'::uuid,
       $t$Asbestos is a real consideration in Australian homes built before the mid-1980s, and wet, disturbed material in an older property should always prompt the question before you start cutting or removing anything.$t$,
       $t$Before you disturb older materials, wet or dry, find out whether they contain asbestos. In Australia, treat any building built or renovated before 31 December 2003 as possibly containing it. In New Zealand, use 1 January 2000. A later date lowers the risk but does not rule asbestos out. You can't tell by looking. Ask for the asbestos register, and where there isn't one, as in most homes, have a competent person check. A register may not cover what is inside walls and ceilings, so have those checked before you cut. If asbestos is suspected, stop, keep people out and call a licensed asbestos assessor or removalist.$t$),
      (2, '59d9c142-f68c-4580-abe9-3dfccf49fd85'::uuid,
       $t$are not exposed to health and safety risks. That duty is not a box-ticking exercise.$t$,
       $t$are not exposed to health and safety risks. New Zealand's Health and Safety at Work Act 2015 also puts the duty on the PCBU, which must look after workers and make sure other people are not put at risk by the work. That duty is not a box-ticking exercise.$t$),
      (3, '59d9c142-f68c-4580-abe9-3dfccf49fd85'::uuid,
       $t$That is exactly what the legislation requires.</p><p>Incident reporting is the part of WHS$t$,
       $t$That is exactly what the legislation requires. In New Zealand, WorkSafe's guidance is to do a risk assessment, get a written entry permit and have a trained standby person. It accepts AS 2865 as the current state of knowledge on confined space entry.</p><p>Incident reporting is the part of WHS$t$),
      (4, '59d9c142-f68c-4580-abe9-3dfccf49fd85'::uuid,
       $t$so you need to know the rules for where you actually work. The practical step is$t$,
       $t$so you need to know the rules for where you actually work. In New Zealand, WorkSafe must be told as soon as possible about a death, a notifiable injury or illness, or a notifiable incident, and the site must not be disturbed until an inspector allows it, except to help someone or make it safe. If someone has died, call WorkSafe immediately on 0800 030 040. The practical step is$t$),
      (5, 'a59a2d4c-a85d-4ffe-896d-4449482b4c86'::uuid,
       $t$connect the drain hose to a suitable discharge point, whether that is a laundry tub, a floor waste, or a bucket large enough to last until your next visit.$t$,
       $t$connect the drain hose to a suitable discharge point, such as a laundry tub or a floor waste, and fix the end so it cannot slip out.$t$)
    ) AS v(row_no, lesson_id, old_text, new_text);

  -- Lock the course before its lessons, the order the course editor uses, so a save made at the
  -- same moment waits for this run or this run waits for it.
  PERFORM 1 FROM lms_courses
    WHERE slug = 'introduction-to-water-damage-restoration' FOR UPDATE;

  FOR r IN SELECT * FROM water_wording LOOP
    SELECT l.content_body INTO body
    FROM lms_lessons l
    JOIN lms_modules m ON m.id = l.module_id
    JOIN lms_courses c ON c.id = m.course_id
    WHERE l.id = r.lesson_id
      AND c.slug = 'introduction-to-water-damage-restoration'
    FOR UPDATE OF l;
    IF body IS NULL THEN
      RAISE EXCEPTION 'Stopped: lesson for row % is not in the water damage course. Nothing was saved.', r.row_no;
    END IF;
    has_old := (length(body) - length(replace(body, r.old_text, ''))) / length(r.old_text);
    has_new := (length(body) - length(replace(body, r.new_text, ''))) / length(r.new_text);
    IF has_old <> 1 OR has_new <> 0 THEN
      RAISE EXCEPTION 'Stopped: row % holds the passage % times and its replacement % times, expected 1 and 0. Nothing was saved.', r.row_no, has_old, has_new;
    END IF;
  END LOOP;

  FOR r IN SELECT * FROM water_wording LOOP
    UPDATE lms_lessons SET content_body = replace(content_body, r.old_text, r.new_text) WHERE id = r.lesson_id;
    done := done + 1;
  END LOOP;
  RAISE NOTICE 'Water damage wording: % passages changed.', done;
END $do$;
