-- CARSI · 10 · CHANGES DATA · Correct twelve safety and fact errors in seven courses
-- Database: DigitalOcean managed Postgres "carsi-db".
-- Reference numbers (A1 to B4) match the founder's review document, approved 27/12/2026.
-- Undo: run db/ops/write/11-revert-lesson-safety-corrections.sql.
-- Keep all seven courses closed in the course editor while this runs: a form opened before the run
-- and saved after it would put the earlier wording back.
-- Changes only lms_lessons.content_body (20 passages in 17 lessons) and two questions in the
-- introduction-to-odour-control-and-removal-techniques knowledge check. No course hours, credits,
-- enrolment, attempt or learner progress row is touched, and question ids stay the same.
-- All-or-nothing: before anything is written, every module must hold one lesson with the old passage
-- exactly once and its replacement not at all, and both questions must match in full. Any other
-- state stops the run and saves nothing, including a second run.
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
      ('A1', 'introduction-to-odour-control-and-removal-techniques', '64e74cc1-f754-4767-af3c-bde62a2a3cbf'::uuid,
       $t$The Safe Work Australia workplace exposure standard for ozone is 0.1 ppm as an eight-hour time-weighted average.$t$,
       $t$In Australia, the workplace limit for ozone is a peak of 0.1 ppm. It is not an average over the day: the reading must not go above it. New Zealand sets the same figure as a ceiling. This is a limit for workers. It does not by itself prove that a space is safe for occupants to return to.$t$),
      ('A1', 'introduction-to-odour-control-and-removal-techniques', 'c51e715d-6e1a-43b7-bfa8-6b4e44b39127'::uuid,
       $t$The ozone rules are not flexible: 0.1 ppm WES, unoccupied building, calibrated meter, confirmed ventilation, signage and locked access.$t$,
       $t$The ozone rules are not flexible: a 0.1 ppm peak limit that is never averaged over the day, an unoccupied building, a calibrated ozone meter, confirmed ventilation, signage and locked access.$t$),
      ('A2', 'introduction-to-odour-control-and-removal-techniques', '8090a191-9da3-42f3-bee5-d0d3d633ce4e'::uuid,
       $t$After treatment, ventilate the zone and confirm clearance with a PID reading below the applicable workplace exposure standard before anyone re-enters.$t$,
       $t$After treatment, ventilate the zone and measure before anyone re-enters. After ozone, use a calibrated ozone meter, because a PID does not measure ozone, and keep everyone out while it reads 0.1 ppm or more. Keep ventilating to bring the reading as low as you can. After thermal fogging, follow the re-entry advice on the product's safety data sheet. A PID can show that vapours remain, but a low reading alone does not clear the space.$t$),
      ('A3', 'air-quality-and-odour-identification-and-deodorisation-essentials', '95e1583f-a023-4e6e-bcc5-8855b1aa9cf2'::uuid,
       $t$For odour work that means, at minimum, an N95 respirator or better, chemical-resistant gloves, and eye protection. If you are running ozone or working with strong deodorising agents, step that up to a full-face respirator.$t$,
       $t$For odour work that means, at minimum, a fitted P2 respirator for particles, chemical-resistant gloves, and eye protection. A P2 does not stop gases or vapours, so for deodorising chemicals use the respirator, filter type and eye protection named on the safety data sheet. Nobody stays in the space while ozone is running, and a respirator does not change that. Start and stop the unit from outside the space, ventilate, then check with a calibrated ozone meter before anyone goes back in.$t$),
      ('A4', 'air-quality-and-odour-identification-and-deodorisation-essentials', '43517c6e-f8ad-495f-9fe3-4b9d277c79b7'::uuid,
       $t$Hydroxyl generators are a more flexible option. They produce hydroxyl radicals that do the same oxidising work, but they can be operated in occupied spaces, which makes them practical on jobs where the occupants cannot easily vacate. They work well against smoke, chemical, and microbial odours and do not leave residues.$t$,
       $t$Hydroxyl generators produce hydroxyl radicals, which also oxidise odour compounds. They can also form other compounds in the air while they run. Keep people, pets and plants out of the treated area while it runs, unless independent test results for your unit and the manufacturer's instructions both support use around people. If people cannot leave, use source removal, ventilation and an air scrubber with HEPA and carbon filters.$t$),
      ('A4', 'air-quality-and-odour-identification-and-deodorisation-essentials', '79813770-73c4-4d4f-940e-6780a3995dd9'::uuid,
       $t$Hydroxyl generators break down odour molecules by producing hydroxyl radicals, and the key practical advantage is that people, pets, and plants can remain in the space during treatment. That makes them genuinely useful for ongoing odour management across a multi-day restoration where the occupants have nowhere else to go.$t$,
       $t$Hydroxyl generators break down odour molecules by producing hydroxyl radicals, but they can form other compounds while they run. Keep people, pets and plants out of the treated area while it runs, unless independent test results for your unit and the manufacturer's instructions both support use around people. If the occupants have nowhere else to go, use source removal, ventilation and carbon filtration first.$t$),
      ('A4', 'introduction-to-odour-control-and-removal-techniques', '64e74cc1-f754-4767-af3c-bde62a2a3cbf'::uuid,
       $t$They produce hydroxyl radicals that oxidise VOC molecules in the air and on surfaces, and because they are safe at manufacturer-specified settings, you can run them in an occupied building. That makes them genuinely useful for widespread moderate odour where the client or tenants cannot vacate.$t$,
       $t$They produce hydroxyl radicals that oxidise VOC molecules in the air and on surfaces. They can also form other compounds while they run. Keep people, pets and plants out of the treated area while it runs, unless independent test results for your unit and the manufacturer's instructions both support use around people. If the client or tenants cannot leave, use source removal, ventilation and an air scrubber with HEPA and carbon filters.$t$),
      ('A4', 'introduction-to-advanced-drying-equipment-and-methods', 'cb3e515c-c007-4280-ac6d-2a3718f5325c'::uuid,
       $t$Hydroxyl generators are your answer for an occupied or partially occupied space. They work safely around people, pets, and materials, and they will start knocking back the odour compounds coming off wet framing and wet insulation.$t$,
       $t$If people are staying in the building, start with removing the source, ventilation and carbon filtration. A hydroxyl generator can help with the odour compounds coming off wet framing and wet insulation, but it can form other compounds while it runs. Keep people, pets and plants out of the treated area while it runs, unless independent test results for your unit and the manufacturer's instructions both support use around people.$t$),
      ('A5', 'moisture-mould-and-indoor-air-quality-understanding-the-link', '0a67bac3-6c38-40ec-90f4-14486bb5752a'::uuid,
       $t$The containment is down, the affected plasterboard and insulation have been removed and disposed of, surfaces have been HEPA vacuumed and wiped with an antimicrobial solution, and the air scrubber has been running on final pass. Before you pack the van, the homeowner walks in and says,$t$,
       $t$The containment is still up, the affected plasterboard and insulation have been removed and disposed of, surfaces have been HEPA vacuumed and wiped with an antimicrobial solution, and the air scrubber has finished its final cleaning pass and is still holding negative pressure. The barriers stay up until clearance is confirmed. The homeowner meets you outside the containment and says,$t$),
      ('A6', 'using-air-scrubbers-and-afds-to-improve-job-site-air-quality', '0cc5cb1d-762b-4897-b09d-d7199aebcd75'::uuid,
       $t$Ducts get stepped on, kinked, and disconnected overnight, and you will not know the negative pressure has failed until your containment barriers start billowing inward.$t$,
       $t$Ducts get stepped on, kinked, and disconnected overnight. In a negative-pressure containment, barriers drawn slightly inward are a sign that it is working. If they hang slack or push outward, it has failed, so stop work and find out why. Check the manometer at the start of every shift instead of relying on how the plastic looks.$t$),
      ('A7', 'using-air-scrubbers-and-afds-to-improve-job-site-air-quality', 'f506cfac-d0a8-45f9-9690-fca03c5ae797'::uuid,
       $t$On an asbestos abatement or infection-control project, a low ACH rate is not just an equipment shortfall, it is a safety problem.$t$,
       $t$On an infection-control project, a low ACH rate is not just an equipment shortfall, it is a safety problem.$t$),
      ('A7', 'using-air-scrubbers-and-afds-to-improve-job-site-air-quality', 'f506cfac-d0a8-45f9-9690-fca03c5ae797'::uuid,
       $t$Asbestos abatement and infection-control environments push into the 6 to 12 ACH range.$t$,
       $t$Infection-control environments push into the 6 to 12 ACH range. Asbestos is different: it is not a job you size from this table. Removal has its own legal controls. Friable asbestos, and more than 10 square metres of non-friable asbestos, needs a licensed removalist. In the ACT, all removal does. Leave it to them.$t$),
      ('A7', 'using-air-scrubbers-and-afds-to-improve-job-site-air-quality', '3949cf07-784c-41c3-9585-27085912a39b'::uuid,
       $t$If you are on a job where asbestos-containing materials are being disturbed, the ACH target climbs to six or higher and the consequences of under-specifying are serious. Use a unit with confirmed HEPA filtration, confirm the filter seals are intact, and do not compromise on airflow capacity.$t$,
       $t$If you find or suspect asbestos, stop work, keep people out and call a licensed asbestos assessor or removalist. A bigger air scrubber does not make it safe to carry on. For every other contained job, use a unit with confirmed HEPA filtration, confirm the filter seals are intact, and do not compromise on airflow capacity.$t$),
      ('A8', 'moisture-mould-and-indoor-air-quality-understanding-the-link', 'c41d6e6e-bd47-4f9f-b918-340b4e3aee4c'::uuid,
       $t$The moment you start cutting drywall, you release a cloud of spores.$t$,
       $t$Before you disturb older materials, find out whether they contain asbestos. In Australia, treat any building built or renovated before 31 December 2003 as possibly containing it. In New Zealand, use 1 January 2000. A later date lowers the risk but does not rule asbestos out. You can't tell by looking. Ask for the asbestos register, and where there isn't one, as in most homes, have a competent person check. A register may not cover what is inside walls and ceilings, so have those checked before you cut. If asbestos is suspected, stop, keep people out and call a licensed asbestos assessor or removalist. The moment you start cutting plasterboard, you release a cloud of spores.$t$),
      ('A8', 'dust-and-particulates-in-indoor-air-control-and-cleaning-strategies', '7f4a3d5b-10a1-40bc-a4b3-dcdd51b70738'::uuid,
       $t$part of the renovation scope. By the time you arrive for the post-construction clean,$t$,
       $t$part of the renovation scope. In an older building, ask what was cut and whether it was checked for asbestos before you clean up any dust. In Australia, older means built or renovated before 31 December 2003, and in New Zealand before 1 January 2000. A later date lowers the risk but does not rule asbestos out. If asbestos was found, or nobody can show you a clear result, stop. Don't sweep or vacuum, keep people out and call a licensed asbestos assessor or removalist. By the time you arrive for the post-construction clean,$t$),
      ('B1', 'hvac-systems-and-indoor-air-quality-what-every-technician-should-know', 'de1d9387-64b4-4faf-ae35-c45f478a265b'::uuid,
       $t$leaking supply ducts in a ceiling cavity or subfloor can pull in insulation fibres, rodent droppings, or mould spores and deliver them directly to the living space.$t$,
       $t$leaking return ducts in a ceiling cavity or subfloor can pull in insulation fibres, rodent droppings, or mould spores, which the system can then carry to the living space. Leaking supply ducts mostly push conditioned air out into the cavity, so the rooms get less of it.$t$),
      ('B2', 'hvac-systems-and-indoor-air-quality-what-every-technician-should-know', '5d5d9853-f8b4-4058-b6fa-882d8c91b400'::uuid,
       $t$regardless of how many times someone changes the filter downstream.$t$,
       $t$regardless of how many times someone changes the filter.$t$),
      ('B2', 'hvac-systems-and-indoor-air-quality-what-every-technician-should-know', '5d5d9853-f8b4-4058-b6fa-882d8c91b400'::uuid,
       $t$because the filter sits downstream of the problem.$t$,
       $t$because the air usually passes through the filter first, then picks up the smell at the coil and drain pan.$t$),
      ('B3', 'dust-and-particulates-in-indoor-air-control-and-cleaning-strategies', '44040b84-83d9-4042-9b13-4a8875622f23'::uuid,
       $t$At that level, the air quality is considered unhealthy for sensitive occupants, including anyone elderly, asthmatic, or immunocompromised. Readings consistently above 12 micrograms per cubic metre are a flag for intervention even in a general residential setting, depending on who lives there.$t$,
       $t$Australia's national outdoor air standards for PM2.5 are 25 micrograms per cubic metre averaged over a day and 8 averaged over a year. There is no matching legal limit for indoor air in homes, so use them as a guide and compare indoor readings with outdoor ones. There are tighter national goals of 20 and 7. An indoor reading that stays above 25, or well above the outdoor reading, deserves action, and sooner where someone is elderly, asthmatic or immunocompromised. A single spot reading is not a daily average.$t$),
      ('B4', 'using-air-scrubbers-and-afds-to-improve-job-site-air-quality', '2735b2fa-2bac-4276-a54a-acf6a59a83f8'::uuid,
       $t$you still need your N95 or P100 respirator fitted and sealed,$t$,
       $t$you still need your P2 respirator, or better, fitted and sealed,$t$)
    ) AS v(ref, slug, module_id, old_text, new_text);

  CREATE TEMP TABLE quiz_wording ON COMMIT DROP AS
    SELECT * FROM (VALUES
      ('A4',
       $t$The tenants cannot leave and the odour is widespread but moderate. Which equipment can run in an occupied building at manufacturer settings?$t$,
       ARRAY[$t$Ozone generators$t$, $t$Thermal foggers$t$, $t$Solvent-based foggers$t$, $t$Hydroxyl generators$t$], 3, $t$Hydroxyl generators are safe to run occupied at manufacturer settings. Ozone needs the building fully unoccupied.$t$,
       $t$The tenants cannot leave and the odour is widespread but moderate. Which equipment suits a building with people in it?$t$,
       ARRAY[$t$An ozone generator$t$, $t$A thermal fogger$t$, $t$A solvent-based fogger$t$, $t$An air scrubber with HEPA and carbon filters$t$], 3, $t$HEPA filters catch particles and carbon reduces many odour gases, without releasing a treatment chemical. You still need to remove the source. Ozone and fogging need people out.$t$),
      ('A1',
       $t$What is the Safe Work Australia workplace exposure standard for ozone that you verify with a calibrated meter?$t$,
       ARRAY[$t$0.25 ppm TWA$t$, $t$0.1 ppm TWA$t$, $t$1 ppm TWA$t$, $t$10 ppm TWA$t$], 1, $t$The standard is 0.1 ppm as an eight-hour average, and you confirm it with a meter, not your nose.$t$,
       $t$What is the workplace limit for ozone in Australia, checked with a calibrated ozone meter?$t$,
       ARRAY[$t$An average of 0.1 ppm over eight hours$t$, $t$A peak of 0.1 ppm$t$, $t$A peak of 1 ppm$t$, $t$An average of 10 ppm over eight hours$t$], 1, $t$The limit is a peak, so the reading must not go above it. You check it with a meter, not your nose.$t$)
    ) AS v(ref, old_question, old_options, old_correct, old_why, new_question, new_options, new_correct, new_why);

  -- Lock the courses before their lessons, the order the course editor uses, so a save made at the
  -- same moment waits for this run or this run waits for it.
  PERFORM 1 FROM lms_courses
    WHERE slug IN (
      'air-quality-and-odour-identification-and-deodorisation-essentials',
      'dust-and-particulates-in-indoor-air-control-and-cleaning-strategies',
      'hvac-systems-and-indoor-air-quality-what-every-technician-should-know',
      'introduction-to-advanced-drying-equipment-and-methods',
      'introduction-to-odour-control-and-removal-techniques',
      'moisture-mould-and-indoor-air-quality-understanding-the-link',
      'using-air-scrubbers-and-afds-to-improve-job-site-air-quality'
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
        AND z.id = '61e24fdc-ef54-4939-beb1-00427602e8c7'::uuid
        AND c.slug = 'introduction-to-odour-control-and-removal-techniques'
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
