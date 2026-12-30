-- CARSI · 14 · CHANGES DATA · Correct carbon monoxide, ozone and asbestos wording in ten courses
-- Database: DigitalOcean managed Postgres "carsi-db".
-- Reference numbers (C1 to C6) match the founder's review document, "lesson corrections, set 2".
-- Undo: run db/ops/write/15-revert-lesson-safety-corrections-set-2.sql. It leaves the study cards corrected.
-- Keep these courses closed in the course editor while this runs: a form opened before the run
-- and saved after it would put the earlier wording back.
-- Changes only lms_lessons.content_body (23 passages in 18 lessons), one question in the
-- introduction-to-monitoring-air-quality-on-the-job-site knowledge check, and one sentence of the
-- introduction-to-applied-structural-drying description, plus up to three truck-mount study cards
-- (lms_lessons.resources) where the old carbon monoxide limit is present. No course hours, credits, enrolment, attempt or
-- learner progress row is touched, and the question id stays the same.
-- All-or-nothing: every module must hold one lesson with the old passage exactly once and its
-- replacement not at all, and the question and description must match. Any other state of those
-- stops the run and saves nothing, including a second run.
DO $do$
DECLARE
  r record;
  body text;
  found integer;
  has_old integer;
  has_new integer;
  done integer := 0;
  asked integer := 0;
  cards integer := 0;
BEGIN
  CREATE TEMP TABLE lesson_wording ON COMMIT DROP AS
    SELECT * FROM (VALUES
      ('C1', 'introduction-to-monitoring-air-quality-on-the-job-site', '8981ea93-acec-4b00-9c96-d29cf21bd00d'::uuid,
       $t$If a client has been running a petrol-powered generator inside an enclosed space and VOC levels are spiking on your meter, the first move is to kill the source and ventilate, not to hand everyone a respirator and carry on.$t$,
       $t$One hazard comes before all of these controls. If a petrol or diesel engine has been running in an enclosed space, assume carbon monoxide. It has no colour, smell or taste, a VOC meter does not measure it, and your usual respirator filters do not stop it. Get everyone who can walk out into fresh air first, and don't go back in to switch the engine off. If someone has collapsed inside, or the engine can't be shut off from outside, stay out, call 000 in Australia or 111 in New Zealand, and tell them you suspect carbon monoxide. Call the same number if anyone is unwell, and get anyone with even a headache checked by a doctor. Nobody goes back in until the fire service, or a competent person with the right meter, has checked every affected area and says it is safe. A clear reading at the doorway is not enough. Once you are told it is safe, keep a carbon monoxide meter on you, and leave at once if the reading rises or it alarms.$t$),
      ('C1', 'introduction-to-monitoring-air-quality-on-the-job-site', 'b93f1ce9-2b8b-40e7-b061-7e0998a6138a'::uuid,
       $t$Run a petrol-powered generator or a diesel desiccant in a semi-enclosed space without adequate ventilation and CO can build to harmful levels faster than most techs expect.$t$,
       $t$Run a petrol-powered generator or a diesel desiccant in an enclosed or semi-enclosed space and CO can build to harmful levels faster than most techs expect, even with doors and windows open. Keep engines and fuel burners outdoors, with the exhaust well away from doors, windows and air intakes.$t$),
      ('C2', 'introduction-to-monitoring-air-quality-on-the-job-site', 'e87b42d6-d5e0-416f-b0e2-6aaa0b8f6067'::uuid,
       $t$If your 4-gas monitor shows CO at 8 ppm before you start a desiccant dehumidifier and 34 ppm thirty minutes later, you know the exhaust is recirculating into the work area.$t$,
       $t$If your 4-gas monitor shows CO at 0 ppm before you start a fuel-fired desiccant dehumidifier and 34 ppm thirty minutes later, treat it as exhaust getting into the work area. Get everyone out into fresh air, shut the unit down from outside, and air the space out. Nobody goes back in until the fire service, or a competent person with the right meter, has checked every affected area and says it is safe. A clear reading at the doorway is not enough. The unit stays off until the exhaust problem is fixed. The workplace limit is 20 ppm averaged over eight hours in both Australia and New Zealand. If your monitor alarms, leave. Don't stay to watch the number.$t$),
      ('C3', 'introduction-to-controlled-environment-drying-methods', 'e312ddc7-539c-4252-8911-8f80a1a07254'::uuid,
       $t$and use propane or electric heating to keep the contained drying zone above 15 degrees Celsius.$t$,
       $t$and use electric heating to keep the contained drying zone above 15 degrees Celsius. Never run a gas, LPG or other fuel-burning heater anywhere inside the building. It gives off carbon monoxide, which you cannot see or smell and which can kill.$t$),
      ('C3', 'introduction-to-advanced-structural-drying', 'f3030e59-331a-47f2-8080-445dec41c7a2'::uuid,
       $t$A realistic scenario here is a technician setting up propane heating in a flooded kitchen to accelerate drying of a timber subfloor.$t$,
       $t$A realistic scenario here is a technician setting up electric heating in a flooded kitchen to accelerate drying of a timber subfloor. It has to be electric, because a gas or other fuel-burning heater gives off carbon monoxide and must not run inside the building. Before it is plugged in, the standing water is gone, a licensed electrician has checked the power, and the heater runs through a safety switch (RCD) with its lead kept clear of water.$t$),
      ('C3', 'structural-drying-core', '29978ac0-0295-41f4-b8e8-4f6028c9b809'::uuid,
       $t$A portable LPG or electric heater directed into the drying zone,$t$,
       $t$A portable electric heater directed into the drying zone,$t$),
      ('C3', 'structural-drying-core', '29978ac0-0295-41f4-b8e8-4f6028c9b809'::uuid,
       $t$LPG heaters introduce combustion byproducts and moisture into the air, so ventilation management becomes part of the job.$t$,
       $t$Don't use LPG or other fuel-burning heaters inside the building. They give off carbon monoxide, which has no colour or smell and can kill, and they add moisture to the air you are trying to dry.$t$),
      ('C4', 'introduction-to-smoke-and-soot-damage-restoration', 'd9e831c3-ace0-421b-bca7-cca769346bd7'::uuid,
       $t$Before anyone re-enters, you clear the space with a calibrated PID or ozone meter. Safe Work Australia sets a workplace exposure standard of 0.1 ppm for ozone, and that is your benchmark for re-entry clearance.$t$,
       $t$Switch the unit off from outside and ventilate. Nobody goes back in until a competent person with a calibrated ozone meter has checked every affected area and says it is safe. A clear reading at the doorway is not enough, and a PID does not measure ozone. In Australia the workplace limit for ozone is a peak of 0.1 ppm, never averaged over the day, and New Zealand sets the same figure as a ceiling. Keep everyone out while the meter reads 0.1 ppm or more, and keep ventilating to bring it as low as you can. The limit is for workers. It does not by itself prove that a space is safe for occupants to return to.$t$),
      ('C4', 'introduction-to-smoke-and-soot-damage-restoration', 'd9e831c3-ace0-421b-bca7-cca769346bd7'::uuid,
       $t$a hydroxyl generator is the alternative. It works more slowly and suits moderate residual odour rather than severe contamination, but it is safe to run in an occupied building at manufacturer settings.$t$,
       $t$go back to source removal, ventilation and an air scrubber with HEPA and carbon filters. A hydroxyl generator suits moderate residual odour rather than severe contamination, but it can form other compounds while it runs. So keep people, pets and plants out of the treated area while it runs, unless independent test results for your unit and the manufacturer's instructions both support use around people.$t$),
      ('C4', 'air-quality-and-odour-identification-and-deodorisation-essentials', '95e1583f-a023-4e6e-bcc5-8855b1aa9cf2'::uuid,
       $t$We'll be running a hydroxyl unit in the hallway for about six hours.$t$,
       $t$We'll be running an air scrubber with a carbon filter in the hallway for about six hours.$t$),
      ('C4', 'air-quality-and-odour-identification-and-deodorisation-essentials', '9bb584bc-cebc-4475-bab6-7032514612e5'::uuid,
       $t$residual odour in contents and soft furnishings can be addressed with hydroxyl generators, which are well suited to occupied or semi-occupied spaces because they do not require the same strict exclusion protocols as ozone.$t$,
       $t$residual odour in contents and soft furnishings can be treated. A hydroxyl generator is one option, but it can form other compounds while it runs. So keep people, pets and plants out of the treated area while it runs, unless independent test results for your unit and the manufacturer's instructions both support use around people.$t$),
      ('C5', 'introduction-to-monitoring-air-quality-on-the-job-site', 'b93f1ce9-2b8b-40e7-b061-7e0998a6138a'::uuid,
       $t$The rule on asbestos is straightforward and non-negotiable: if the building was constructed before 1990, you treat asbestos as present until an accredited asbestos assessor has confirmed otherwise. That is not a guideline, it is a legal requirement across every Australian state.$t$,
       $t$The rule on asbestos is straightforward: if the building was built or renovated before 31 December 2003, or before 1 January 2000 in New Zealand, treat suspect materials as asbestos until a competent person has confirmed otherwise, such as a licensed asbestos assessor in Australia or an asbestos surveyor in New Zealand. A later date lowers the risk but does not rule asbestos out.$t$),
      ('C5', 'introduction-to-monitoring-air-quality-on-the-job-site', '1e0d2b09-a813-406d-b1df-e5f244d34f1c'::uuid,
       $t$You know that on any pre-1990 building, you assume asbestos is present until an accredited assessor says otherwise.$t$,
       $t$You know that in any building built or renovated before 31 December 2003, or before 1 January 2000 in New Zealand, you treat suspect materials as asbestos until a competent person confirms otherwise.$t$),
      ('C5', 'documenting-and-reporting-air-quality-improvements', '6b072785-6d9f-42bd-8eb3-85c747964818'::uuid,
       $t$In Australia, any building constructed before 1990 should be treated as potentially containing asbestos-containing materials until a licensed asbestos assessor has confirmed otherwise.$t$,
       $t$In Australia, any building built or renovated before 31 December 2003 should be treated as potentially containing asbestos until a competent person has confirmed otherwise, such as a licensed asbestos assessor in Australia or an asbestos surveyor in New Zealand. In New Zealand, use 1 January 2000. A later date lowers the risk but does not rule asbestos out.$t$),
      ('C5', 'documenting-and-reporting-air-quality-improvements', '9371f8d1-bed6-4705-bc3c-5d44fa752393'::uuid,
       $t$serious hazards like asbestos in pre-1990 buildings and$t$,
       $t$serious hazards like asbestos in buildings built or renovated before 2004 and$t$),
      ('C5', 'introduction-to-asbestos-asbestos-awareness', 'd35a7cb4-3689-4fcf-9704-7b39b53eae34'::uuid,
       $t$Every time you walk into a pre-1990 building, asbestos awareness$t$,
       $t$Every time you walk into a building that was built or renovated before 2004, asbestos awareness$t$),
      ('C5', 'introduction-to-asbestos-asbestos-awareness', '134cb284-dca1-450a-bc43-5f5047f90940'::uuid,
       $t$The rule is straightforward: treat all pre-1990 materials as potentially containing asbestos until you have confirmation otherwise.$t$,
       $t$The rule is straightforward: in any building built or renovated before 31 December 2003, or before 1 January 2000 in New Zealand, treat suspect materials as containing asbestos until you have confirmation otherwise. A later date lowers the risk but does not rule asbestos out.$t$),
      ('C5', 'introduction-to-asbestos-asbestos-awareness', '134cb284-dca1-450a-bc43-5f5047f90940'::uuid,
       $t$asking the question on every pre-1990 job,$t$,
       $t$asking the question on every job,$t$),
      ('C5', 'introduction-to-asbestos-asbestos-awareness', 'deeb495f-9b42-4c75-aecb-95d4b9ef392d'::uuid,
       $t$might walk into a pre-1990 building and not think twice$t$,
       $t$might walk into an older building and not think twice$t$),
      ('C5', 'introduction-to-asbestos-asbestos-awareness', 'deeb495f-9b42-4c75-aecb-95d4b9ef392d'::uuid,
       $t$walk into a pre-1990 residential or commercial property,$t$,
       $t$walk into any residential or commercial property built or renovated before 2004,$t$),
      ('C5', 'introduction-to-water-damage-marketing-and-sales', '5fd44d3d-2f5f-4fd2-8fa7-927899aa6a92'::uuid,
       $t$If you are working in any building constructed before 1990, asbestos awareness training is not optional.$t$,
       $t$If you are working in any building built or renovated before 2004, asbestos awareness training is not optional.$t$),
      ('C5', 'safe-work-method-statements-swms-course', '77808e55-660d-4126-9c5d-948416bc601f'::uuid,
       $t$Any job in a pre-1990 building where asbestos-containing materials might be disturbed triggers the requirement.$t$,
       $t$In Australia, any construction work that involves, or is likely to involve, disturbing asbestos triggers the requirement, whatever the age of the building.$t$),
      ('C5', 'safe-work-method-statements-swms-course', '0501619a-bbf6-4271-acae-caee541fa670'::uuid,
       $t$suspected asbestos in a pre-1990 building,$t$,
       $t$suspected asbestos in a building of any age,$t$)
    ) AS v(ref, slug, module_id, old_text, new_text);

  CREATE TEMP TABLE quiz_wording ON COMMIT DROP AS
    SELECT * FROM (VALUES
      ('C1',
       $t$A petrol generator is running inside an enclosed space and VOC readings are spiking. What is the first move?$t$,
       ARRAY[$t$Issue respirators and carry on$t$, $t$Rotate workers every ten minutes$t$, $t$Shut off the source, ventilate$t$, $t$Add more air movers inside$t$], 2, $t$The hierarchy of controls puts removing the source first and PPE last.$t$,
       $t$You find a petrol generator running inside an enclosed space. What is the first move?$t$,
       ARRAY[$t$Fit respirators and keep on working$t$, $t$Open a window and check the VOC meter$t$, $t$Get everyone out into the fresh air$t$, $t$Go in and switch the generator off$t$], 2, $t$Engine exhaust contains carbon monoxide, which you can't see or smell. Get out first. Call 000 (111 in New Zealand) if anyone is unwell. Nobody goes back in until the fire service, or a competent person with the right meter, has checked every affected area and says it is safe.$t$)
    ) AS v(ref, old_question, old_options, old_correct, old_why, new_question, new_options, new_correct, new_why);

  -- Lock the courses before their lessons, the order the course editor uses, so a save made at the
  -- same moment waits for this run or this run waits for it.
  PERFORM 1 FROM lms_courses
    WHERE slug IN (
      'air-quality-and-odour-identification-and-deodorisation-essentials',
      'documenting-and-reporting-air-quality-improvements',
      'introduction-to-advanced-structural-drying',
      'introduction-to-applied-structural-drying',
      'introduction-to-asbestos-asbestos-awareness',
      'introduction-to-controlled-environment-drying-methods',
      'introduction-to-monitoring-air-quality-on-the-job-site',
      'introduction-to-smoke-and-soot-damage-restoration',
      'introduction-to-water-damage-marketing-and-sales',
      'safe-work-method-statements-swms-course',
      'structural-drying-core'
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
        AND z.id = 'd3da3b01-a1f6-4f56-8231-eba1be0d8389'::uuid
        AND c.slug = 'introduction-to-monitoring-air-quality-on-the-job-site'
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

  -- One sentence on the course page.
  UPDATE lms_courses SET description = replace(description, $t$produce monitoring and documentation records that meet IICRC and insurance requirements.$t$, $t$produce clear monitoring and documentation records for insurers and clients.$t$)
    WHERE slug = 'introduction-to-applied-structural-drying'
      AND (length(description) - length(replace(description, $t$produce monitoring and documentation records that meet IICRC and insurance requirements.$t$, ''))) = length($t$produce monitoring and documentation records that meet IICRC and insurance requirements.$t$)
      AND position($t$produce clear monitoring and documentation records for insurers and clients.$t$ in description) = 0;
  GET DIAGNOSTICS found = ROW_COUNT;
  IF found <> 1 THEN
    RAISE EXCEPTION 'Stopped: C6 course description matched % rows, expected 1. Nothing was saved.', found;
  END IF;

  -- Study cards in ccw-carsi-truckmount-operations. The live copy of these cards could not be read
  -- beforehand and may not exist, so a card without the old words is left alone and never stops the run.
  FOR r IN
    SELECT * FROM (VALUES
      ('e3b20003-0e5c-4b8a-9d3e-7a6f2c9b1d53'::uuid, $t$30 ppm CO as an 8-hour TWA, reducing to 20 ppm effective 2026 (Safe Work Australia).$t$, $t$20 ppm CO as an 8-hour TWA, since 1 December 2026 (Safe Work Australia).$t$),
      ('e3b20007-0e5c-4b8a-9d3e-7a6f2c9b1d57'::uuid, $t$The current CO exposure standard value — 30 ppm, reducing to 20 ppm in 2026 — and$t$, $t$The current CO exposure standard value — 20 ppm as an 8-hour TWA — and$t$),
      ('e3b20007-0e5c-4b8a-9d3e-7a6f2c9b1d57'::uuid, $t$state the AU exposure standard (30 → 20 ppm)$t$, $t$state the AU exposure standard (20 ppm)$t$)
    ) AS v(lesson_id, old_text, new_text)
  LOOP
    UPDATE lms_lessons l SET resources = replace(l.resources::text, r.old_text, r.new_text)::jsonb
      FROM lms_modules m JOIN lms_courses c ON c.id = m.course_id
      WHERE l.id = r.lesson_id AND m.id = l.module_id AND c.slug = 'ccw-carsi-truckmount-operations'
        AND position(r.old_text in l.resources::text) > 0;
    GET DIAGNOSTICS found = ROW_COUNT;
    cards := cards + found;
  END LOOP;
  RAISE NOTICE 'Lesson corrections: % passages, % quiz questions and % study cards changed, and one course description.', done, asked, cards;
END $do$;
