-- CARSI · 16 · CHANGES DATA · Correct the switchboard wording in Water Damage Restoration Fundamentals
-- Database: DigitalOcean managed Postgres "carsi-db".
-- The lesson told technicians to isolate a circuit and confirm it dead themselves. It now says to keep
-- out until a licensed electrician has confirmed the supply is off, as CARSI's other courses do.
-- Undo: run db/ops/write/17-revert-switchboard-safety-wording.sql.
-- Keep the course closed in the course editor while this runs: a form opened before the run and saved
-- after it would put the earlier wording back.
-- Changes only lms_lessons.content_body (two passages) and two quiz questions. No course hours,
-- credits, enrolment, attempt or learner progress row is touched, and question ids stay the same.
-- All-or-nothing: each passage must appear exactly once in the course and its replacement not at all,
-- and both questions must match in full. Any other state stops the run and saves nothing, including a
-- second run.
DO $do$
DECLARE
  r record;
  target text := 'water-damage-restoration-fundamentals';
  has_old integer;
  has_new integer;
  found integer;
  done integer := 0;
  asked integer := 0;
BEGIN
  CREATE TEMP TABLE lesson_wording ON COMMIT DROP AS
    SELECT * FROM (VALUES
      ('L1', $t$You do not reach for the leads &mdash; you isolate the circuit at the switchboard, confirm it is dead, and only then connect your own extraction gear through a portable RCD that$t$,
       $t$You do not reach for the leads, and nobody steps into that water until the supply is off and a licensed electrician has confirmed it. Switch off at the switchboard yourself only if you can reach it dry-footed and there is no chance water has got into it. Otherwise stay away from it, warn others and wait for the electrician. A switch in the off position does not prove a circuit is dead. Then connect your own extraction gear, from a supply the electrician has confirmed is safe, through a portable RCD that$t$),
      ('L2', $t$elimination beats PPE. Isolate power, use an RCD, work with tested-and-tagged leads.$t$,
       $t$elimination beats PPE. Have the power isolated and confirmed by a licensed electrician, use an RCD, and work with tested-and-tagged leads.$t$)
    ) AS v(ref, old_text, new_text);

  CREATE TEMP TABLE quiz_wording ON COMMIT DROP AS
    SELECT * FROM (VALUES
      ('Q1', '618e4230-aa48-4ed6-977b-2389f20971e2'::uuid, $t$There is standing water near a live 230 V power board. What do you do first?$t$, 2,
       ARRAY[$t$Reach in and unplug the leads quickly before the water spreads$t$, $t$Start extracting the water immediately, keeping well clear of the board$t$, $t$Isolate the circuit at the board and confirm it is dead$t$, $t$Throw a dry towel over the board and carry on working$t$],
       $t$Water and 230 V mains are a fatal mix. Isolate the circuit at the switchboard and confirm it is dead before any contact — never reach into energised standing water.$t$,
       ARRAY[$t$Reach in and unplug the leads quickly before the water spreads$t$, $t$Start extracting the water immediately, keeping well clear of the board$t$, $t$Keep everyone out until an electrician confirms the power is off$t$, $t$Throw a dry towel over the board and carry on working$t$],
       $t$Water and 230 V mains can kill. Nobody enters the water until the supply is off and a licensed electrician has confirmed it. Switch off at the board yourself only if you can reach it dry-footed and there is no chance water has got into it.$t$),
      ('Q2', 'e7798876-961d-4e4c-a2f0-f91ded4cc2d1'::uuid, $t$You must work near standing water and a live 230 V supply. What comes first?$t$, 1,
       ARRAY[$t$Start extracting straight away and keep a close watch for sparks$t$, $t$Isolate and confirm the power is dead, and use an RCD$t$, $t$Wear thicker rubber gloves and boots, then carry on as normal$t$, $t$Nothing special is required if you work quickly and carefully enough$t$],
       $t$Isolate the circuit, confirm it is dead, and run portable equipment through an RCD on tested-and-tagged leads. Water and 230 V mains can be fatal.$t$,
       ARRAY[$t$Start extracting straight away and keep a close watch for sparks$t$, $t$Power off, confirmed by an electrician, then use an RCD$t$, $t$Wear thicker rubber gloves and boots, then carry on as normal$t$, $t$Nothing special is required if you work quickly and carefully enough$t$],
       $t$A licensed electrician confirms the supply is off before anyone works near the water. Then run portable equipment through an RCD on tested-and-tagged leads. Water and 230 V mains can kill.$t$)
    ) AS v(ref, quiz_id, question, correct, old_options, old_why, new_options, new_why);

  -- Lock the course before its lessons, the order the course editor uses, so a save made at the same
  -- moment waits for this run or this run waits for it.
  PERFORM 1 FROM lms_courses WHERE slug = target FOR UPDATE;
  PERFORM 1 FROM lms_lessons l
    JOIN lms_modules m ON m.id = l.module_id
    JOIN lms_courses c ON c.id = m.course_id
    WHERE c.slug = target ORDER BY l.id FOR UPDATE OF l;

  FOR r IN SELECT * FROM lesson_wording LOOP
    SELECT coalesce(sum((length(l.content_body) - length(replace(l.content_body, r.old_text, ''))) / length(r.old_text)), 0),
           coalesce(sum((length(l.content_body) - length(replace(l.content_body, r.new_text, ''))) / length(r.new_text)), 0)
      INTO has_old, has_new
      FROM lms_lessons l
      JOIN lms_modules m ON m.id = l.module_id
      JOIN lms_courses c ON c.id = m.course_id
      WHERE c.slug = target;
    IF has_old <> 1 OR has_new <> 0 THEN
      RAISE EXCEPTION 'Stopped: % appears % times and its replacement % times, expected 1 and 0. Nothing was saved.', r.ref, has_old, has_new;
    END IF;
  END LOOP;

  FOR r IN SELECT * FROM lesson_wording LOOP
    UPDATE lms_lessons l
      SET content_body = replace(l.content_body, r.old_text, r.new_text)
      FROM lms_modules m
      JOIN lms_courses c ON c.id = m.course_id
      WHERE m.id = l.module_id AND c.slug = target AND strpos(l.content_body, r.old_text) > 0;
    GET DIAGNOSTICS found = ROW_COUNT;
    IF found <> 1 THEN
      RAISE EXCEPTION 'Stopped: % changed % lessons, expected 1. Nothing was saved.', r.ref, found;
    END IF;
    done := done + 1;
  END LOOP;

  -- Options are stored as {"text": ...} objects, or plain strings on older rows.
  FOR r IN SELECT * FROM quiz_wording LOOP
    UPDATE lms_quiz_questions q
      SET options = (SELECT jsonb_agg(jsonb_build_object('text', o.t) ORDER BY o.n) FROM unnest(r.new_options) WITH ORDINALITY AS o(t, n)),
          explanation = r.new_why
      FROM lms_quizzes z
      JOIN lms_courses c ON c.id = z.course_id
      WHERE q.quiz_id = z.id
        AND z.id = r.quiz_id
        AND c.slug = target
        AND q.question_text = r.question
        AND q.correct_index = r.correct
        AND q.explanation = r.old_why
        AND (SELECT array_agg(coalesce(e.v ->> 'text', e.v #>> '{}') ORDER BY e.n) FROM jsonb_array_elements(q.options) WITH ORDINALITY AS e(v, n)) = r.old_options;
    GET DIAGNOSTICS found = ROW_COUNT;
    IF found <> 1 THEN
      RAISE EXCEPTION 'Stopped: quiz question % matched % rows, expected 1. Nothing was saved.', r.ref, found;
    END IF;
    asked := asked + 1;
  END LOOP;
  RAISE NOTICE 'Switchboard wording: % passages and % quiz questions changed.', done, asked;
END $do$;
