-- CARSI · 18 · CHANGES DATA · Correct switchboard, respirator and mould product wording in eleven courses
-- Database: DigitalOcean managed Postgres "carsi-db".
-- Reference numbers (E1 to E6 and M1 to M4) match the founder's review document, "lesson corrections, set 3".
-- Undo: run db/ops/write/19-revert-lesson-safety-corrections-set-3.sql.
-- Keep these courses closed in the course editor while this runs: a form opened before the run
-- and saved after it would put the earlier wording back.
-- Changes only lms_lessons.content_body (19 passages in 14 lessons) and one question in
-- the introduction-to-water-extraction-methods knowledge check. No course hours, credits, enrolment,
-- attempt or learner progress row is touched, and the question id stays the same.
-- All-or-nothing: every module must hold one lesson with the old passage exactly once and its
-- replacement not at all, and the question must match. Any other state stops the
-- run and saves nothing, including a second run.
DO $do$
DECLARE
  r record;
  body text;
  found integer;
  has_old integer;
  has_new integer;
  done integer := 0;
  asked integer := 0;
BEGIN
  CREATE TEMP TABLE lesson_wording ON COMMIT DROP AS
    SELECT * FROM (VALUES
      ('E1', 'air-movers-for-professional-restoration-specs-selection-on-site-assessment', 'dc374667-ad8c-4201-b4b6-6dbcf86865a0'::uuid,
       $t$Pull the cover off the switchboard early, count the breakers, and trace which outlets belong to which.$t$,
       $t$Leave the switchboard cover on. There are live parts behind it, and only a licensed electrician takes it off. Read the circuit labels instead, and ask the owner which outlets share a circuit. If the labels are missing or unclear, treat nearby outlets as one circuit until an electrician has traced them. If the switchboard is wet, or may have been, stay away from it and call the electrician.$t$),
      ('E2', 'water-damage-essentials', '37112567-8504-45f7-92dd-91797c5dcebc'::uuid,
       $t$Your first call at any wet loss is to confirm that power to the affected area has been isolated at the switchboard, and that an RCD, a safety switch, is in place and tested before any equipment goes in.$t$,
       $t$Nobody steps into a wet area until the power to it is off and a licensed electrician has confirmed it. Switch off at the switchboard yourself only if you can reach it dry-footed and there is no chance water has got into it. Otherwise stay away from it, warn others and call a licensed electrician. An RCD, a safety switch, must also be in place and tested before any equipment goes in.$t$),
      ('E2', 'water-damage-essentials', '37112567-8504-45f7-92dd-91797c5dcebc'::uuid,
       $t$A typical conversation at the switchboard might go like this:$t$,
       $t$A typical conversation when you arrive might go like this:$t$),
      ('E2', 'water-damage-essentials', '37112567-8504-45f7-92dd-91797c5dcebc'::uuid,
       $t$Your answer is to check the switchboard yourself, identify which circuits cover the wet zone, confirm isolation, and run your RCD test before a single lead goes into a GPO.$t$,
       $t$Your answer is that everyone stays out of the wet area until a licensed electrician has confirmed that every circuit feeding it is off. Then you run your RCD test before a single lead goes into a GPO the electrician has confirmed is safe.$t$),
      ('E3', 'introduction-to-water-extraction-methods', '382b71ad-e8c2-4865-9be0-f1da07049c28'::uuid,
       $t$You need the power isolated at the switchboard, confirmed by someone who actually knows what they are doing. If the owner is not sure, or if there is any visible damage to wiring, switchboards, or appliances that have been submerged, get a licensed electrician on site before you enter.$t$,
       $t$Keep everyone out of the water until the power is off and a licensed electrician has confirmed it. Switch off at the switchboard yourself only if you can reach it dry-footed and there is no chance water has got into it. Otherwise stay away from it, warn others and call a licensed electrician. A switch in the off position does not prove a circuit is dead. If there is any doubt, wait for the electrician.$t$),
      ('E3', 'introduction-to-water-extraction-methods', '382b71ad-e8c2-4865-9be0-f1da07049c28'::uuid,
       $t$but I need to confirm isolation at the board before we go in, just standard practice on any water job.$t$,
       $t$but nobody goes in until a licensed electrician has confirmed the power is off. That's standard practice on any water job.$t$),
      ('E3', 'introduction-to-water-extraction-methods', '3b33b665-9f55-4e9a-ae27-87a7e20e0514'::uuid,
       $t$Your response is to isolate the relevant circuits at the board before any extraction equipment goes into that space.$t$,
       $t$Your response is to keep everyone out until the power to that area is off and a licensed electrician has confirmed it. Only then does any extraction equipment go into that space.$t$),
      ('E3', 'introduction-to-water-extraction-methods', '1535fb55-9a85-414c-ad09-ec195ea628b2'::uuid,
       $t$electrical isolation confirmed at the board, not just at a switch;$t$,
       $t$power off and confirmed by a licensed electrician, not just switched off;$t$),
      ('E4', 'risk-assessment-course', '35aa5bbf-b3d8-4b76-b792-02c41dc7aca3'::uuid,
       $t$and you isolate the power at the switchboard before any wet work begins.$t$,
       $t$and you have a licensed electrician isolate the power and confirm it is off before any wet work begins. The switchboard is in the wet zone, so nobody else goes near it.$t$),
      ('E4', 'risk-assessment-course', '367b6563-ae1e-47d9-964a-b8dbad6cfa59'::uuid,
       $t$Isolate the circuit at the switchboard, confirm the RCD is functioning,$t$,
       $t$Have a licensed electrician isolate the circuit and confirm it is off, run your equipment from a supply the electrician has confirmed is safe through a tested RCD,$t$),
      ('E5', 'job-safety-and-environmental-analysis-jsea-course', '44017552-5dcc-4769-80d8-6a6d1bea8c66'::uuid,
       $t$The engineering control is isolating the circuit at the switchboard before any water extraction begins.$t$,
       $t$The control that matters most is having a licensed electrician isolate the circuit and confirm it is off before any water extraction begins.$t$),
      ('E6', 'introduction-to-water-damage-in-commercial-buildings', '1a5b1f1d-5a2b-45d6-a6b9-84c1ef15b510'::uuid,
       $t$not a substitute for isolating the supply at the board before you work$t$,
       $t$not a substitute for having a licensed electrician isolate the supply and confirm it is off before you work$t$),
      ('M1', 'air-quality-and-odour-identification-and-deodorisation-essentials', '95e1583f-a023-4e6e-bcc5-8855b1aa9cf2'::uuid,
       $t$an N95 respirator or better,$t$,
       $t$a P2 respirator or better,$t$),
      ('M1', 'air-quality-and-odour-identification-and-deodorisation-essentials', '95e1583f-a023-4e6e-bcc5-8855b1aa9cf2'::uuid,
       $t$If you are running ozone or working with strong deodorising agents, step that up to a full-face respirator.$t$,
       $t$A P2 respirator stops particles, not gases or vapours. For strong deodorising agents, use the respirator and cartridge named on the product's safety data sheet. Nobody goes into a space while it is being treated with ozone, whatever respirator they have. Afterwards, keep everyone out until the space has been aired and a calibrated ozone meter, read from the doorway, shows less than 0.1 ppm.$t$),
      ('M2', 'using-air-scrubbers-and-afds-to-improve-job-site-air-quality', '2735b2fa-2bac-4276-a54a-acf6a59a83f8'::uuid,
       $t$your N95 or P100 respirator fitted and sealed,$t$,
       $t$your P2 or higher respirator fitted and sealed,$t$),
      ('M3', 'level-1-mould-remediation-2cc96b85', '94c2dca9-6ad4-4139-88c3-1fd74d5b772f'::uuid,
       $t$a P2 or N95 respirator fitted and checked,$t$,
       $t$a P2 respirator, fitted and checked,$t$),
      ('M3', 'level-2-mould-remediation-30ee3492', 'f8cf073e-2a54-45d5-ab70-c2d5dcc52534'::uuid,
       $t$An N95 or P2 respirator handles most Level 2 work adequately.$t$,
       $t$A P2 respirator that you have been fit tested for, and that you fit check each time you put it on, handles most Level 2 work adequately.$t$),
      ('M3', 'level-2-mould-remediation-30ee3492', 'f8cf073e-2a54-45d5-ab70-c2d5dcc52534'::uuid,
       $t$move to a half-face respirator with P100 cartridges.$t$,
       $t$move to a full-face respirator with P3 filters.$t$),
      ('M4', 'introduction-to-iaq-and-mould', '51646657-0c00-47f7-bf17-3b9a8cb9c71e'::uuid,
       $t$The antimicrobial you use needs to be either EPA-registered or TGA-listed. Check the label before you use it on a job, because using an unregistered product on a remediation project$t$,
       $t$The antimicrobial you use needs to be a product sold in the country you are working in, whose label says it is for mould on that type of surface. A United States EPA registration does not count here. Check the label and the safety data sheet before you use it on a job, because using the wrong product on a remediation project$t$)
    ) AS v(ref, slug, module_id, old_text, new_text);

  CREATE TEMP TABLE quiz_wording ON COMMIT DROP AS
    SELECT * FROM (VALUES
      ('E3',
       $t$The owner says they turned off all the power points. What do you do?$t$,
       ARRAY[$t$Accept it and begin extraction$t$, $t$Check the lights are off$t$, $t$Unplug appliances then start working$t$, $t$Confirm isolation at the switchboard$t$], 3, $t$Standing water and energised circuits are lethal, and an owner's word or switched-off lights prove nothing.$t$,
       $t$The owner says they turned off all the power points. What do you do?$t$,
       ARRAY[$t$Accept it and begin extraction$t$, $t$Check the lights are off$t$, $t$Unplug appliances then start working$t$, $t$Keep out until an electrician confirms$t$], 3, $t$Standing water and live circuits can kill, and an owner's word or switched-off lights prove nothing. Nobody goes in until a licensed electrician has confirmed the power is off.$t$)
    ) AS v(ref, old_question, old_options, old_correct, old_why, new_question, new_options, new_correct, new_why);

  -- Lock the courses before their lessons, the order the course editor uses, so a save made at the
  -- same moment waits for this run or this run waits for it.
  PERFORM 1 FROM lms_courses
    WHERE slug IN (
      'air-movers-for-professional-restoration-specs-selection-on-site-assessment',
      'air-quality-and-odour-identification-and-deodorisation-essentials',
      'introduction-to-iaq-and-mould',
      'introduction-to-water-damage-in-commercial-buildings',
      'introduction-to-water-extraction-methods',
      'job-safety-and-environmental-analysis-jsea-course',
      'level-1-mould-remediation-2cc96b85',
      'level-2-mould-remediation-30ee3492',
      'risk-assessment-course',
      'using-air-scrubbers-and-afds-to-improve-job-site-air-quality',
      'water-damage-essentials'
    ) ORDER BY slug FOR UPDATE;

  FOR r IN SELECT * FROM lesson_wording LOOP
    SELECT count(*) INTO found
    FROM lms_lessons l
    JOIN lms_modules m ON m.id = l.module_id
    JOIN lms_courses c ON c.id = m.course_id
    WHERE m.id = r.module_id AND c.slug = r.slug;
    IF found <> 1 THEN
      RAISE EXCEPTION 'Stopped: % expected one lesson in module % of %, found %. Nothing was saved.', r.ref, r.module_id, r.slug, found;
    END IF;
    SELECT coalesce(l.content_body, '') INTO body FROM lms_lessons l WHERE l.module_id = r.module_id FOR UPDATE;
    has_old := (length(body) - length(replace(body, r.old_text, ''))) / length(r.old_text);
    has_new := (length(body) - length(replace(body, r.new_text, ''))) / length(r.new_text);
    IF has_old <> 1 OR has_new <> 0 THEN
      RAISE EXCEPTION 'Stopped: % in module % holds the passage % times and its replacement % times, expected 1 and 0. Nothing was saved.', r.ref, r.module_id, has_old, has_new;
    END IF;
  END LOOP;

  FOR r IN SELECT * FROM lesson_wording LOOP
    UPDATE lms_lessons SET content_body = replace(content_body, r.old_text, r.new_text) WHERE module_id = r.module_id;
    done := done + 1;
  END LOOP;

  -- Options are stored as {"text": ...} objects, or plain strings on older rows.
  FOR r IN SELECT * FROM quiz_wording LOOP
    UPDATE lms_quiz_questions q
      SET question_text = r.new_question,
          options = (SELECT jsonb_agg(jsonb_build_object('text', o.t) ORDER BY o.n) FROM unnest(r.new_options) WITH ORDINALITY AS o(t, n)),
          correct_index = r.new_correct,
          explanation = r.new_why
      FROM lms_quizzes z
      JOIN lms_courses c ON c.id = z.course_id
      WHERE q.quiz_id = z.id
        AND z.id = '8298b386-793a-44ea-b490-92f09392d353'::uuid
        AND c.slug = 'introduction-to-water-extraction-methods'
        AND q.question_text = r.old_question
        AND q.correct_index = r.old_correct
        AND q.explanation = r.old_why
        AND (SELECT array_agg(coalesce(e.v ->> 'text', e.v #>> '{}') ORDER BY e.n) FROM jsonb_array_elements(q.options) WITH ORDINALITY AS e(v, n)) = r.old_options;
    GET DIAGNOSTICS found = ROW_COUNT;
    IF found <> 1 THEN
      RAISE EXCEPTION 'Stopped: quiz question % matched % rows, expected 1. Nothing was saved.', r.ref, found;
    END IF;
    asked := asked + 1;
  END LOOP;
  RAISE NOTICE 'Lesson corrections: % passages and % quiz questions changed.', done, asked;
END $do$;
