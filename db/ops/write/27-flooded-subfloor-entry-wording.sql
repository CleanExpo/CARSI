-- CARSI · 27 · CHANGES DATA · Water damage safety: flooded subfloor entry, two lesson passages and one quiz question (set 6)
-- WORDING: approved by the owner on 31/12/2026. Checked by AI only. No qualified person has reviewed it.
-- Merging changes no live lesson. A live run needs its own approval from the owner.
-- Undo: run db/ops/write/28-revert-flooded-subfloor-entry-wording.sql. Keep this course closed in the course editor while this runs.
-- Changes only lms_lessons.content_body (two passages) and one lms_quiz_questions row in one course. No course
-- hours, credits, enrolment, attempt or learner progress row is touched. The position of the right answer stays.
-- A learner part-way through this quiz may need to restart it, so run this at a quiet time.
-- The quiz is matched on its full stored text. The live quiz row and lessons have not been read.
-- All-or-nothing: any other state stops the run and saves nothing, including a second run.
DO $do$
DECLARE
  r record;
  has_old integer;
  has_new integer;
  target uuid;
  changed integer;
  course constant text := 'introduction-to-safety-procedures-for-water-damage-work';
BEGIN
  PERFORM 1 FROM lms_courses WHERE slug = course FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Stopped: course not found. Nothing was saved.';
  END IF;
  PERFORM 1 FROM lms_lessons l JOIN lms_modules m ON m.id = l.module_id JOIN lms_courses c ON c.id = m.course_id
    WHERE c.slug = course ORDER BY l.id FOR UPDATE OF l;

  FOR r IN SELECT * FROM (VALUES
      ('W1', $t$Any subfloor space that has been flooded must be treated as a confined space until a competent person with calibrated gas detection equipment has tested the atmosphere.$t$,
       $t$Any subfloor space that has been flooded must be treated as a confined space. A competent person with calibrated gas detection equipment must test the air from outside before anyone enters. A good reading is not enough on its own: a competent person (in the ACT, a licensed asbestos assessor) must rule out asbestos, a licensed electrician must confirm in writing that the power is off and that any solar panels and batteries are safe, and entry also needs a written permit, trained people, a rescue plan and a standby person outside.$t$),
      ('W2', $t$A flooded subfloor is a confined space under the Model WHS Regulations until the atmosphere has been tested by a competent person with calibrated gas detection equipment.$t$,
       $t$A flooded subfloor must be treated as a confined space, and the air must be tested from outside by a competent person with calibrated gas detection equipment before anyone enters.$t$)
    ) AS v(ref, old_text, new_text)
  LOOP
    SELECT coalesce(sum((length(b) - length(replace(b, r.old_text, ''))) / length(r.old_text)), 0),
           coalesce(sum((length(b) - length(replace(b, r.new_text, ''))) / length(r.new_text)), 0),
           (array_agg(id) FILTER (WHERE strpos(b, r.old_text) > 0))[1]
      INTO has_old, has_new, target
    FROM (SELECT l.id, coalesce(l.content_body, '') AS b
          FROM lms_lessons l JOIN lms_modules m ON m.id = l.module_id JOIN lms_courses c ON c.id = m.course_id
          WHERE c.slug = course) x;
    IF has_old <> 1 OR has_new <> 0 THEN
      RAISE EXCEPTION 'Stopped: % holds the passage % times and its replacement % times, expected 1 and 0. Nothing was saved.', r.ref, has_old, has_new;
    END IF;
    UPDATE lms_lessons SET content_body = replace(content_body, r.old_text, r.new_text) WHERE id = target;
  END LOOP;

  -- Options are stored as {"text": ...} objects, or plain strings on older rows. Each keeps its own shape.
  UPDATE lms_quiz_questions q
    SET question_text = $t$A flooded subfloor needs its air checked. Who does that, and when?$t$,
        options = (SELECT jsonb_agg(CASE WHEN jsonb_typeof(e.v) = 'object' THEN e.v || jsonb_build_object('text', o.t)
                                    ELSE to_jsonb(o.t) END ORDER BY o.n)
                   FROM jsonb_array_elements(CASE WHEN jsonb_typeof(q.options) = 'array' THEN q.options ELSE '[]'::jsonb END) WITH ORDINALITY AS e(v, n)
                   JOIN unnest(ARRAY[$t$First technician in, wearing a mask$t$, $t$A competent person, before anyone enters$t$, $t$Any crew member, before pumping starts$t$, $t$The electrician, after power is restored$t$]) WITH ORDINALITY AS o(t, n) ON o.n = e.n),
        explanation = $t$Treat a flooded subfloor as a confined space. A competent person with calibrated gas detection equipment tests the air from outside before anyone enters. Low oxygen and toxic gas may give no warning. Air testing is not the only step: a competent person (in the ACT, a licensed asbestos assessor) must rule out asbestos, a licensed electrician must confirm in writing that the power is off and that any solar panels and batteries are safe, and confined space entry also needs a written permit, trained people, a rescue plan and a standby person outside.$t$
    FROM lms_quizzes z JOIN lms_courses c ON c.id = z.course_id
    WHERE q.quiz_id = z.id AND z.id = '8f05827b-f869-4ad4-94ab-ec2a55868311'::uuid AND c.slug = course
      AND q.question_text = $t$Before anyone goes into a flooded subfloor space, what must happen first?$t$
      AND q.correct_index = 1
      AND q.explanation = $t$A flooded subfloor is a confined space until a competent person with calibrated gas detection has tested the atmosphere. Oxygen depletion and toxic gas cannot be seen or smelled in time.$t$
      AND (SELECT array_agg(coalesce(e.v ->> 'text', e.v #>> '{}') ORDER BY e.n)
           FROM jsonb_array_elements(CASE WHEN jsonb_typeof(q.options) = 'array' THEN q.options ELSE '[]'::jsonb END) WITH ORDINALITY AS e(v, n))
        = ARRAY[$t$Pump out all the standing water$t$, $t$A competent person tests the air$t$, $t$Run air movers through the void$t$, $t$Probe the bearers for structural damage$t$];
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 1 THEN
    RAISE EXCEPTION 'Stopped: the quiz question matched % rows, expected 1. Nothing was saved.', changed;
  END IF;

  -- A second copy that already holds this wording would leave the undo unable to tell the two apart.
  SELECT count(*) INTO changed
    FROM lms_quiz_questions q JOIN lms_quizzes z ON z.id = q.quiz_id JOIN lms_courses c ON c.id = z.course_id
    WHERE z.id = '8f05827b-f869-4ad4-94ab-ec2a55868311'::uuid AND c.slug = course
      AND q.question_text = $t$A flooded subfloor needs its air checked. Who does that, and when?$t$ AND q.correct_index = 1 AND q.explanation = $t$Treat a flooded subfloor as a confined space. A competent person with calibrated gas detection equipment tests the air from outside before anyone enters. Low oxygen and toxic gas may give no warning. Air testing is not the only step: a competent person (in the ACT, a licensed asbestos assessor) must rule out asbestos, a licensed electrician must confirm in writing that the power is off and that any solar panels and batteries are safe, and confined space entry also needs a written permit, trained people, a rescue plan and a standby person outside.$t$
      AND (SELECT array_agg(coalesce(e.v ->> 'text', e.v #>> '{}') ORDER BY e.n)
             FROM jsonb_array_elements(CASE WHEN jsonb_typeof(q.options) = 'array' THEN q.options ELSE '[]'::jsonb END) WITH ORDINALITY AS e(v, n)) = ARRAY[$t$First technician in, wearing a mask$t$, $t$A competent person, before anyone enters$t$, $t$Any crew member, before pumping starts$t$, $t$The electrician, after power is restored$t$];
  IF changed <> 1 THEN
    RAISE EXCEPTION 'Stopped: the quiz question now has % copies with the same wording, expected 1. Nothing was saved.', changed;
  END IF;
  RAISE NOTICE 'Water damage safety: 2 passages and 1 quiz question changed.';
END $do$;
