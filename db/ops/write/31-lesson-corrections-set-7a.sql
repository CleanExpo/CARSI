-- CARSI · 31 · CHANGES DATA · Lesson corrections, set 7a: 10 courses
-- WORDING: approved by the owner on 31/12/2026. Checked by AI only. No qualified person has reviewed it.
-- Merging changes no live lesson. A live run needs its own approval from the owner.
-- Run after files 18, 23, 25 and 27. The live quiz rows and lessons have not been read.
-- Undo: run db/ops/write/32-revert-lesson-corrections-set-7a.sql.
-- Keep these courses closed in the course editor while this runs: a form opened before the run and saved
-- after it would put the other wording back.
-- Changes only lms_lessons.content_body (26 passages) and the options and explanation of 3 lms_quiz_questions rows,
-- in 10 courses. No course hours, credits, enrolment, attempt or learner progress row is touched. The position of
-- each right answer stays. A learner part-way through one of these quizzes may need to restart it, so run this at
-- a quiet time.
-- Each lesson is found by its course and by the passage itself, which must appear exactly once in the whole course
-- and its replacement not at all. All-or-nothing: any other state stops the run and saves nothing.
DO $do$
DECLARE
  r record;
  found integer;
  has_old integer;
  has_new integer;
  target uuid;
  changed integer;
  done integer := 0;
  asked integer := 0;
BEGIN
  CREATE TEMP TABLE lesson_wording ON COMMIT DROP AS
    SELECT * FROM (VALUES
      ('S7-1', 'introduction-to-safety-procedures-for-water-damage-work',
       $t$The job you should now be able to handle is a Category 3 sewage loss in a residential subfloor. That is one of the highest-risk scenarios in the industry.$t$,
       $t$The job you should now be able to recognise and plan for is a Category 3 sewage loss in a residential subfloor. This course does not qualify you to enter a confined space. Only trained people go in, under a written permit, after a competent person (in the ACT, a licensed asbestos assessor) has ruled out asbestos, a licensed electrician has confirmed in writing that the power is off and that any solar panels and batteries are safe, and the air has been tested from outside by a competent person, with a rescue plan and a standby person outside. A sewage loss in a subfloor is one of the highest-risk scenarios in the industry.$t$),
      ('S7-2', 'introduction-to-safety-procedures-for-water-damage-work',
       $t$test the atmosphere with calibrated equipment before anyone goes under the floor,$t$,
       $t$have a competent person test the air from outside before anyone goes under the floor,$t$),
      ('S7-3', 'introduction-to-applied-structural-drying',
       $t$Your practical response is to close off the space, add a heater to bring the ambient temperature up toward 24 to 26 degrees$t$,
       $t$Your practical response is to close off the space, add an electric heater to bring the ambient temperature up toward 24 to 26 degrees$t$),
      ('S7-4', 'introduction-to-applied-structural-drying',
       $t$That is an accurate, honest explanation that reassures the client and sets a realistic expectation.$t$,
       $t$That is an accurate, honest explanation that reassures the client and sets a realistic expectation. Never run a gas, LPG or other fuel-burning heater anywhere inside the building. It gives off carbon monoxide, which you cannot see or smell and which can kill.$t$),
      ('S7-6', 'introduction-to-advanced-drying-equipment-and-methods',
       $t$If you are running a propane heater, you need adequate ventilation, full stop. Carbon monoxide accumulation in an enclosed drying zone is a serious risk and not one you manage by cracking a window and hoping for the best. Electric resistance heaters are safer in enclosed spaces, though the running costs are higher.$t$,
       $t$Use electric heating. Never run a gas, LPG or other fuel-burning heater anywhere inside the building. It gives off carbon monoxide, which you cannot see or smell and which can kill, and opening a window does not make it safe.$t$),
      ('S7-7', 'introduction-to-advanced-drying-equipment-and-methods',
       $t$An axial mover produces a high-velocity, narrow beam of air, which makes it ideal for floor-level carpet and subfloor drying, and for directing airflow into wall cavities.$t$,
       $t$A centrifugal mover produces a focused, higher-pressure stream of air, which makes it ideal for floor-level carpet drying along the wall base, and for directing airflow into wall cavities.$t$),
      ('S7-8', 'introduction-to-advanced-drying-equipment-and-methods',
       $t$A centrifugal mover, by contrast, produces a broader, higher-volume airflow. It covers more area but with less directional precision,$t$,
       $t$An axial mover, by contrast, moves a higher volume of air at lower pressure. It covers more area but with less directional precision,$t$),
      ('S7-9', 'introduction-to-advanced-drying-equipment-and-methods',
       $t$The large centrifugal units are moving a high volume of air across the open living area, but the axial movers positioned$t$,
       $t$The large axial units are moving a high volume of air across the open living area, but the centrifugal movers positioned$t$),
      ('S7-10', 'introduction-to-advanced-drying-equipment-and-methods',
       $t$Using a centrifugal mover in that hallway would push$t$,
       $t$Using an axial mover in that hallway would push$t$),
      ('S7-11', 'introduction-to-advanced-drying-equipment-and-methods',
       $t$In the basement, centrifugal air movers will give you broad coverage across the open carpark floor. On the ground floor where you have office partitioning, axial movers directed$t$,
       $t$In the basement, axial air movers will give you broad coverage across the open carpark floor. On the ground floor where you have office partitioning, centrifugal movers directed$t$),
      ('S7-12', 'introduction-to-advanced-drying-equipment-and-methods',
       $t$You deploy centrifugal air movers to circulate air through the ceiling void and axial movers at floor level to drive airflow across the slab surface.$t$,
       $t$You deploy axial air movers to circulate air through the ceiling void and centrifugal movers at floor level to drive airflow across the slab surface.$t$),
      ('S7-13', 'introduction-to-advanced-drying-equipment-and-methods',
       $t$an axial mover, a centrifugal mover, and a snail fan and know which one belongs where,$t$,
       $t$an axial mover and a centrifugal mover, often called a snail fan, and know which one belongs where,$t$),
      ('S7-15', 'introduction-to-water-damage-principles',
       $t$and grains of moisture per kilogram of air.$t$,
       $t$and grams of moisture per kilogram of air.$t$),
      ('S7-16', 'introduction-to-water-damage-principles',
       $t$and grains per kilogram (the absolute moisture content$t$,
       $t$and grams per kilogram (the absolute moisture content$t$),
      ('S7-17', 'introduction-to-water-damage-principles',
       $t$relative humidity, and grains per kilogram of air,$t$,
       $t$relative humidity, and grams per kilogram of air,$t$),
      ('S7-18', 'introduction-to-water-damage-principles',
       $t$where conditions require it, heating equipment.$t$,
       $t$where conditions require it, electric heating. Never run a gas, LPG or other fuel-burning heater anywhere inside the building. It gives off carbon monoxide, which you cannot see or smell and which can kill.$t$),
      ('S7-20', 'introduction-to-water-damage-in-commercial-buildings',
       $t$If it needs to be isolated, isolate it.$t$,
       $t$If it needs to be isolated, have them isolate it.$t$),
      ('S7-21', 'introduction-to-water-damage-in-commercial-buildings',
       $t$Get on the roof if it is safe to do so, check the drains, check the flashings at penetrations, and photograph everything before the roofing contractor gets there and changes the scene.$t$,
       $t$Stay off the roof. Ask a roofing contractor to check the drains and the flashings at penetrations, and to photograph everything before any repair changes the scene.$t$),
      ('S7-22', 'introduction-to-water-extraction-methods',
       $t$run the discharge hose to a drain or outside, and let it$t$,
       $t$run the discharge hose to the disposal point that suits the water category, as the waste disposal lesson explains, and let it$t$),
      ('S7-23', 'introduction-to-water-extraction-methods',
       $t$with your hose run through the front door.$t$,
       $t$with your hose run through the front door. Park so the exhaust faces away from every door, window and air intake, because it gives off carbon monoxide, which you cannot see or smell and which can kill.$t$),
      ('S7-24', 'introduction-to-using-personal-protective-equipment',
       $t$Remove contact lenses immediately if worn, then irrigate with clean running water for a minimum of 15 minutes. Do not stop early because it seems to be improving. After irrigation, go directly to an emergency department or call the Poisons Information Centre on 13 11 26.$t$,
       $t$Start rinsing straight away with cool, clean running water and keep going for at least 20 minutes. If contact lenses are worn, take them out as soon as you can, unless the eye is badly damaged. Do not stop early because it seems to be improving. Have someone call 000, or 111 in New Zealand, while you rinse. For advice, call the Poisons Information Centre on 13 11 26, or the National Poisons Centre on 0800 764 766 in New Zealand.$t$),
      ('S7-26', 'introduction-to-odour-control-and-removal-techniques',
       $t$and the use of ozone equipment in occupied or semi-occupied spaces. Before you deploy any deodourisation equipment, confirm the building is unoccupied as required,$t$,
       $t$and the use of ozone equipment. Before you run ozone, confirm that the whole building is empty of people and pets. For any other deodorisation equipment, confirm who has to be out,$t$),
      ('S7-27', 'introduction-to-odour-control-and-removal-techniques',
       $t$the space must be unoccupied during treatment. That is not optional$t$,
       $t$the space must be unoccupied during treatment. For ozone, the whole building must be empty, and it is ventilated for at least four hours afterwards. That is not optional$t$),
      ('S7-28', 'introduction-to-odour-control-and-removal-techniques',
       $t$If you are working with a solvent-based product in a confined space,$t$,
       $t$If you are working with a solvent-based product in a small or poorly ventilated room,$t$),
      ('S7-29', 'introduction-to-structural-drying-concepts',
       $t$consider whether you need a supplementary heat source to hold the space.$t$,
       $t$consider whether you need electric heating to hold the space. Never run a gas, LPG or other fuel-burning heater anywhere inside the building. It gives off carbon monoxide, which you cannot see or smell and which can kill.$t$),
      ('S7-30', 'introduction-to-water-damage-restoration',
       $t$has to happen before interior drying makes any sense.$t$,
       $t$has to happen before interior drying makes any sense. That is a job for a roofer or another trade competent to work at heights, not you.$t$)
    ) AS v(ref, slug, old_text, new_text);
  ALTER TABLE lesson_wording ADD COLUMN lesson_id uuid;

  -- Lock the courses, then their lessons, the order the course editor uses.
  PERFORM 1 FROM lms_courses WHERE slug IN (
      'introduction-to-advanced-drying-equipment-and-methods',
      'introduction-to-applied-structural-drying',
      'introduction-to-odour-control-and-removal-techniques',
      'introduction-to-safety-procedures-for-water-damage-work',
      'introduction-to-structural-drying-concepts',
      'introduction-to-using-personal-protective-equipment',
      'introduction-to-water-damage-in-commercial-buildings',
      'introduction-to-water-damage-principles',
      'introduction-to-water-damage-restoration',
      'introduction-to-water-extraction-methods'
    ) ORDER BY slug FOR UPDATE;
  GET DIAGNOSTICS found = ROW_COUNT;
  IF found <> 10 THEN
    RAISE EXCEPTION 'Stopped: expected 10 courses, found %. Nothing was saved.', found;
  END IF;
  PERFORM 1 FROM lms_lessons l
    JOIN lms_modules m ON m.id = l.module_id
    JOIN lms_courses c ON c.id = m.course_id
    WHERE c.slug IN (SELECT slug FROM lesson_wording)
    ORDER BY l.id FOR UPDATE OF l;

  -- Check every passage before changing any.
  FOR r IN SELECT * FROM lesson_wording LOOP
    SELECT coalesce(sum((length(b) - length(replace(b, r.old_text, ''))) / length(r.old_text)), 0),
           coalesce(sum((length(b) - length(replace(b, r.new_text, ''))) / length(r.new_text)), 0),
           (array_agg(id) FILTER (WHERE strpos(b, r.old_text) > 0))[1]
      INTO has_old, has_new, target
    FROM (SELECT l.id, coalesce(l.content_body, '') AS b
          FROM lms_lessons l
          JOIN lms_modules m ON m.id = l.module_id
          JOIN lms_courses c ON c.id = m.course_id
          WHERE c.slug = r.slug) x;
    -- Some passages add to the earlier sentence or shorten it, so one wording can sit inside the other. That
    -- copy is not a separate appearance.
    has_new := has_new - (length(r.old_text) - length(replace(r.old_text, r.new_text, ''))) / length(r.new_text);
    IF has_old <> 1 OR has_new <> 0 THEN
      RAISE EXCEPTION 'Stopped: % in % holds the passage % times and its replacement % times, expected 1 and 0. Nothing was saved.', r.ref, r.slug, has_old, has_new;
    END IF;
    UPDATE lesson_wording SET lesson_id = target WHERE ref = r.ref;
  END LOOP;

  FOR r IN SELECT * FROM lesson_wording LOOP
    UPDATE lms_lessons SET content_body = replace(content_body, r.old_text, r.new_text)
      WHERE id = r.lesson_id AND strpos(content_body, r.old_text) > 0;
    GET DIAGNOSTICS changed = ROW_COUNT;
    IF changed <> 1 THEN
      RAISE EXCEPTION 'Stopped: % did not change exactly one lesson. Nothing was saved.', r.ref;
    END IF;
    done := done + 1;
  END LOOP;

  -- Options are stored as {"text": ...} objects, or plain strings on older rows. Each keeps its own shape. The full stored question must match.
  FOR r IN SELECT * FROM (VALUES
      ('S7-Q5', 'introduction-to-applied-structural-drying', 'df77f4c3-a9e4-4dcd-8393-21d6bb68d8e3'::uuid, $t$Air movers have run against a plasterboard wall for two days with little change in readings. What opens the cavity to airflow?$t$, 0,
       ARRAY[$t$Cut holes at the wall base$t$, $t$Add three more air movers outside$t$, $t$Turn the dehumidifier up to maximum$t$, $t$Run the air movers harder overnight$t$], $t$Pointing air at the face only dries the surface; the bottom plate can stay saturated until an airflow path is created.$t$,
       ARRAY[$t$Cut base holes after safety checks$t$, $t$Add three more air movers outside$t$, $t$Turn the dehumidifier up to maximum$t$, $t$Run the air movers harder overnight$t$], $t$Pointing air at the face only dries the surface; the bottom plate can stay saturated until an airflow path is created. Before anyone cuts, the asbestos, cable, pipe and power checks must be clear.$t$),
      ('S7-Q14', 'introduction-to-advanced-drying-equipment-and-methods', '10fbeb1a-6208-47a5-b163-2e27a2854e65'::uuid, $t$You need to push a concentrated stream of air into a wall cavity through the gap at the base. Which air mover suits this?$t$, 2,
       ARRAY[$t$Centrifugal mover with broad flow$t$, $t$Air scrubber with HEPA filter$t$, $t$Axial mover with narrow beam$t$, $t$Heated blower with ducted outlet$t$], $t$Axial movers give a directed, high-velocity stream, while centrifugal movers give broad coverage with less precision.$t$,
       ARRAY[$t$Axial mover with broad flow$t$, $t$Air scrubber with HEPA filter$t$, $t$Centrifugal mover with focused stream$t$, $t$Heated blower with ducted outlet$t$], $t$Centrifugal movers give a focused, higher-pressure stream, while axial movers give broad coverage with less precision.$t$),
      ('S7-Q19', 'introduction-to-water-damage-principles', 'c41b92f8-eb5b-46ee-a490-283e7f8edb4c'::uuid, $t$Which reading shows the absolute moisture content of air, regardless of temperature?$t$, 1,
       ARRAY[$t$Dry bulb temperature$t$, $t$Grains per kilogram$t$, $t$Relative humidity percentage$t$, $t$Moisture content percentage$t$], $t$Relative humidity depends on temperature, while grains per kilogram measures the actual moisture the air holds.$t$,
       ARRAY[$t$Dry bulb temperature$t$, $t$Grams per kilogram$t$, $t$Relative humidity percentage$t$, $t$Moisture content percentage$t$], $t$Relative humidity depends on temperature, while grams per kilogram measures the actual moisture the air holds.$t$)
    ) AS v(ref, slug, quiz_id, question, correct, old_options, old_why, new_options, new_why)
  LOOP
    UPDATE lms_quiz_questions q
      SET options = (SELECT jsonb_agg(CASE WHEN jsonb_typeof(e.v) = 'object' THEN e.v || jsonb_build_object('text', o.t)
                                      ELSE to_jsonb(o.t) END ORDER BY o.n)
                     FROM jsonb_array_elements(CASE WHEN jsonb_typeof(q.options) = 'array' THEN q.options ELSE '[]'::jsonb END) WITH ORDINALITY AS e(v, n)
                     JOIN unnest(r.new_options) WITH ORDINALITY AS o(t, n) ON o.n = e.n),
          explanation = r.new_why
      FROM lms_quizzes z JOIN lms_courses c ON c.id = z.course_id
      WHERE q.quiz_id = z.id AND z.id = r.quiz_id AND c.slug = r.slug
        AND q.question_text = r.question AND q.correct_index = r.correct AND q.explanation = r.old_why
        AND (SELECT array_agg(coalesce(e.v ->> 'text', e.v #>> '{}') ORDER BY e.n)
             FROM jsonb_array_elements(CASE WHEN jsonb_typeof(q.options) = 'array' THEN q.options ELSE '[]'::jsonb END) WITH ORDINALITY AS e(v, n)) = r.old_options;
    GET DIAGNOSTICS changed = ROW_COUNT;
    IF changed <> 1 THEN
      RAISE EXCEPTION 'Stopped: % matched % quiz questions, expected 1. Nothing was saved.', r.ref, changed;
    END IF;
    -- A second copy that already holds this wording would leave the undo unable to tell the two apart.
    SELECT count(*) INTO changed
      FROM lms_quiz_questions q JOIN lms_quizzes z ON z.id = q.quiz_id JOIN lms_courses c ON c.id = z.course_id
      WHERE z.id = r.quiz_id AND c.slug = r.slug
        AND q.question_text = r.question AND q.correct_index = r.correct AND q.explanation = r.new_why
        AND (SELECT array_agg(coalesce(e.v ->> 'text', e.v #>> '{}') ORDER BY e.n)
               FROM jsonb_array_elements(CASE WHEN jsonb_typeof(q.options) = 'array' THEN q.options ELSE '[]'::jsonb END) WITH ORDINALITY AS e(v, n)) = r.new_options;
    IF changed <> 1 THEN
      RAISE EXCEPTION 'Stopped: % now has % copies with the same wording, expected 1. Nothing was saved.', r.ref, changed;
    END IF;
    asked := asked + 1;
  END LOOP;

  RAISE NOTICE 'Renewal course corrections, set 7a: % passages and % quiz questions changed.', done, asked;
END $do$;
