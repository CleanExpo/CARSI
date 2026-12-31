-- CARSI · 29 · CHANGES DATA · Using the front of a switchboard safely: training wording in five courses
-- WORDING: approved by the owner on 31/12/2026. Checked by AI only. No electrician or other qualified person has
-- reviewed it. Merging changes no live lesson. A live run needs its own approval from the owner.
-- Run after files 16, 18, 20 and 23: it replaces wording that 16, 18 and 20 add. Undo this before undoing any of
-- them. Undo: run db/ops/write/30-revert-switchboard-front-use.sql.
-- Keep these courses closed in the course editor while this runs: a form opened before the run and saved
-- after it would put the other wording back.
-- Changes only lms_lessons.content_body (5 passages in 5 courses) and the explanation of one quiz question. No
-- course hours, credits, enrolment, attempt or learner progress row is touched. A learner part-way through that
-- quiz may need to restart it, so run this at a quiet time.
-- Each lesson is found by its course and by the passage itself. The passage must appear exactly once in the whole
-- course and its replacement not at all. All-or-nothing: any other state stops the run and saves nothing.
DO $do$
DECLARE
  r record;
  found integer;
  has_old integer;
  has_new integer;
  target uuid;
  changed integer;
  done integer := 0;
BEGIN
  CREATE TEMP TABLE lesson_wording ON COMMIT DROP AS
    SELECT * FROM (VALUES
      ('SB1', 'water-damage-restoration-fundamentals',
       $t$Switch off at the switchboard yourself only if you can reach it dry-footed and there is no chance water has got into it. Otherwise stay away from it, warn others and wait for the electrician. A switch in the off position does not prove a circuit is dead. Then connect your own$t$,
       $t$If you can hear thunder or see lightning, or a storm is close, stay away from the switchboard until the storm has passed. Do not open its door or use its switches. Do not plug in or unplug equipment. Warn others to stay away. Keep everyone out of the wet area while you wait. If water has reached the switchboard, or may have at any time, stay away from it even if it looks dry now, warn others and call a licensed electrician. Do not use it until a licensed electrician has checked it and said it is safe. The same applies after an earthquake, or if the building has structural damage. Where water may have reached any power, nobody goes into the wet area until a licensed electrician has confirmed that the power is off. Nobody goes into a subfloor or roof space until a licensed electrician has confirmed that the power is off. Never take off the safety panel, reach behind it, or test, change or repair the wiring. That is a licensed electrician's work. Never reset a tripped safety switch on a switchboard. You can still test and reset your own portable safety switch before you use it. Never reset a tripped circuit breaker on a switchboard. Leave it off and call a licensed electrician. Never remove someone else's lock or tag, and leave the power off until a licensed electrician says it is safe to turn on. Solar panels and batteries can stay live when the mains are off. If the building has either, nobody goes into a subfloor or roof space or cuts into a wall, floor or ceiling until a licensed electrician says it is safe. After a storm, flood or earthquake, stay away from the panels, the batteries and their switches. Go to the switchboard only if no storm is close, and either you are sure that water has never reached it and there has been no earthquake or structural damage, or a licensed electrician has since said it is safe to use. You can use the switches on the front of a switchboard yourself, but only when all of this is true: your employer or business has trained and authorised you, the person in charge of the building agrees, the board is dry and undamaged with its safety panel in place, your hands and footwear are dry, and you can reach the board without going through a wet area. If any of these is not true, do not use the switches. Call a licensed electrician. Before you switch anything off, ask what the board feeds. If it feeds medical equipment, or nobody is sure, do not switch off. Keep everyone out and call a licensed electrician, and call 000 in Australia or 111 in New Zealand if anyone is in danger. Check with the person in charge before you cut power to alarms, pumps or fridges. Note which lights and appliances are working. Then read the labels and switch off the circuits for the affected area. Switch off the main switch instead if any label is missing or unclear, or if anyone will go into a subfloor or roof space or cut into a wall, floor or ceiling. There may be more than one main switch or switchboard. Lock the switches off. If a lock cannot be fitted, attach a danger tag with your name, phone number, and the date and time. In New Zealand there are two separate rules. If the board has a way to lock the isolation, you must use it. If there is a risk that someone could turn the power back on by mistake, whoever works on the isolated wiring or equipment must also fix a warning notice there. CARSI's rule is that you fix the notice yourself when you switch off. Then, from a dry spot and without touching anything wet, check that the lights and appliances you noted no longer come on. If anything still works, or you cannot check, treat the power as on and call a licensed electrician. Even a good check does not prove that every wire is dead. Switching off yourself does not replace the electrician. Your employer or business must give you the training, instruction and supervision to do this safely. That is a duty under work health and safety law in Australia and under the Health and Safety at Work Act 2015 in New Zealand. Once a licensed electrician has confirmed that the power is off, connect your own $t$),
      ('SB2', 'air-movers-for-professional-restoration-specs-selection-on-site-assessment',
       $t$Leave the switchboard cover on. There are live parts behind it, and only a licensed electrician takes it off. Read the circuit labels instead, and ask the owner which outlets share a circuit. If the labels are missing or unclear, treat nearby outlets as one circuit until an electrician has traced them. If the switchboard is wet, or may have been, stay away from it and call the electrician.$t$,
       $t$If you can hear thunder or see lightning, or a storm is close, stay away from the switchboard until the storm has passed. Do not open its door or use its switches. Do not plug in or unplug equipment. Warn others to stay away. Keep everyone out of the wet area while you wait. If water has reached the switchboard, or may have at any time, stay away from it even if it looks dry now, warn others and call a licensed electrician. Do not use it until a licensed electrician has checked it and said it is safe. The same applies after an earthquake, or if the building has structural damage. Where water may have reached any power, nobody goes into the wet area until a licensed electrician has confirmed that the power is off. Leave the safety panel on. There are live parts behind it, and only a licensed electrician takes it off. Go to the switchboard only if no storm is close, and either you are sure that water has never reached it and there has been no earthquake or structural damage, or a licensed electrician has since said it is safe to use. You can open the hinged door of the switchboard and read the circuit labels, as long as the site's rules allow it, the board is dry and undamaged, and your hands, footwear and the floor are dry. Ask the owner which outlets share a circuit. If you cannot safely read the labels, or they are missing or unclear, treat nearby outlets as one circuit until an electrician has traced them. Before you switch a circuit off, ask what it feeds. If it feeds medical equipment, or nobody is sure, do not switch it off, and call a licensed electrician. Otherwise, you can switch it off at the front of the board, but only when all of this is true: your employer or business has trained and authorised you, the person in charge of the building agrees, the board is dry and undamaged with its safety panel in place, your hands and footwear are dry, and you can reach the board without going through a wet area. If any of these is not true, leave it alone and call a licensed electrician. After switching off, lock it, or attach a danger tag if a lock cannot be fitted. In New Zealand you must lock it where the board has a way to do it, and also fix a warning notice if there is a risk that someone could turn the power back on by mistake. Never remove someone else's lock or tag. If a circuit breaker or a safety switch on the switchboard trips, leave it off. Never reset it yourself, even if you think your machines overloaded it. Touch nothing, including the machines, leads and plugs, keep everyone away and call a licensed electrician. $t$),
      ('SB3', 'water-damage-essentials',
       $t$Switch off at the switchboard yourself only if you can reach it dry-footed and there is no chance water has got into it. Otherwise stay away from it, warn others and call a licensed electrician.$t$,
       $t$If you can hear thunder or see lightning, or a storm is close, stay away from the switchboard until the storm has passed. Do not open its door or use its switches. Do not plug in or unplug equipment. Warn others to stay away. Keep everyone out of the wet area while you wait. If water has reached the switchboard, or may have at any time, stay away from it even if it looks dry now, warn others and call a licensed electrician. Do not use it until a licensed electrician has checked it and said it is safe. The same applies after an earthquake, or if the building has structural damage. Where water may have reached any power, nobody goes into the wet area until a licensed electrician has confirmed that the power is off. Nobody goes into a subfloor or roof space until a licensed electrician has confirmed that the power is off. Never take off the safety panel, reach behind it, or test, change or repair the wiring. That is a licensed electrician's work. Never reset a tripped safety switch on a switchboard. You can still test and reset your own portable safety switch before you use it. Never reset a tripped circuit breaker on a switchboard. Leave it off and call a licensed electrician. Never remove someone else's lock or tag, and leave the power off until a licensed electrician says it is safe to turn on. Solar panels and batteries can stay live when the mains are off. If the building has either, nobody goes into a subfloor or roof space or cuts into a wall, floor or ceiling until a licensed electrician says it is safe. After a storm, flood or earthquake, stay away from the panels, the batteries and their switches. Go to the switchboard only if no storm is close, and either you are sure that water has never reached it and there has been no earthquake or structural damage, or a licensed electrician has since said it is safe to use. You can use the switches on the front of a switchboard yourself, but only when all of this is true: your employer or business has trained and authorised you, the person in charge of the building agrees, the board is dry and undamaged with its safety panel in place, your hands and footwear are dry, and you can reach the board without going through a wet area. If any of these is not true, do not use the switches. Call a licensed electrician. Before you switch anything off, ask what the board feeds. If it feeds medical equipment, or nobody is sure, do not switch off. Keep everyone out and call a licensed electrician, and call 000 in Australia or 111 in New Zealand if anyone is in danger. Check with the person in charge before you cut power to alarms, pumps or fridges. Note which lights and appliances are working. Then read the labels and switch off the circuits for the affected area. Switch off the main switch instead if any label is missing or unclear, or if anyone will go into a subfloor or roof space or cut into a wall, floor or ceiling. There may be more than one main switch or switchboard. Lock the switches off. If a lock cannot be fitted, attach a danger tag with your name, phone number, and the date and time. In New Zealand there are two separate rules. If the board has a way to lock the isolation, you must use it. If there is a risk that someone could turn the power back on by mistake, whoever works on the isolated wiring or equipment must also fix a warning notice there. CARSI's rule is that you fix the notice yourself when you switch off. Then, from a dry spot and without touching anything wet, check that the lights and appliances you noted no longer come on. If anything still works, or you cannot check, treat the power as on and call a licensed electrician. Even a good check does not prove that every wire is dead. Switching off yourself does not replace the electrician. Your employer or business must give you the training, instruction and supervision to do this safely. That is a duty under work health and safety law in Australia and under the Health and Safety at Work Act 2015 in New Zealand. $t$),
      ('SB4', 'introduction-to-water-extraction-methods',
       $t$Switch off at the switchboard yourself only if you can reach it dry-footed and there is no chance water has got into it. Otherwise stay away from it, warn others and call a licensed electrician. A switch in the off position does not prove a circuit is dead.$t$,
       $t$If you can hear thunder or see lightning, or a storm is close, stay away from the switchboard until the storm has passed. Do not open its door or use its switches. Do not plug in or unplug equipment. Warn others to stay away. Keep everyone out of the wet area while you wait. If water has reached the switchboard, or may have at any time, stay away from it even if it looks dry now, warn others and call a licensed electrician. Do not use it until a licensed electrician has checked it and said it is safe. The same applies after an earthquake, or if the building has structural damage. Where water may have reached any power, nobody goes into the wet area until a licensed electrician has confirmed that the power is off. Nobody goes into a subfloor or roof space until a licensed electrician has confirmed that the power is off. Never take off the safety panel, reach behind it, or test, change or repair the wiring. That is a licensed electrician's work. Never reset a tripped safety switch on a switchboard. You can still test and reset your own portable safety switch before you use it. Never reset a tripped circuit breaker on a switchboard. Leave it off and call a licensed electrician. Never remove someone else's lock or tag, and leave the power off until a licensed electrician says it is safe to turn on. Solar panels and batteries can stay live when the mains are off. If the building has either, nobody goes into a subfloor or roof space or cuts into a wall, floor or ceiling until a licensed electrician says it is safe. After a storm, flood or earthquake, stay away from the panels, the batteries and their switches. Go to the switchboard only if no storm is close, and either you are sure that water has never reached it and there has been no earthquake or structural damage, or a licensed electrician has since said it is safe to use. You can use the switches on the front of a switchboard yourself, but only when all of this is true: your employer or business has trained and authorised you, the person in charge of the building agrees, the board is dry and undamaged with its safety panel in place, your hands and footwear are dry, and you can reach the board without going through a wet area. If any of these is not true, do not use the switches. Call a licensed electrician. Before you switch anything off, ask what the board feeds. If it feeds medical equipment, or nobody is sure, do not switch off. Keep everyone out and call a licensed electrician, and call 000 in Australia or 111 in New Zealand if anyone is in danger. Check with the person in charge before you cut power to alarms, pumps or fridges. Note which lights and appliances are working. Then read the labels and switch off the circuits for the affected area. Switch off the main switch instead if any label is missing or unclear, or if anyone will go into a subfloor or roof space or cut into a wall, floor or ceiling. There may be more than one main switch or switchboard. Lock the switches off. If a lock cannot be fitted, attach a danger tag with your name, phone number, and the date and time. In New Zealand there are two separate rules. If the board has a way to lock the isolation, you must use it. If there is a risk that someone could turn the power back on by mistake, whoever works on the isolated wiring or equipment must also fix a warning notice there. CARSI's rule is that you fix the notice yourself when you switch off. Then, from a dry spot and without touching anything wet, check that the lights and appliances you noted no longer come on. If anything still works, or you cannot check, treat the power as on and call a licensed electrician. Even a good check does not prove that every wire is dead. Switching off yourself does not replace the electrician. Your employer or business must give you the training, instruction and supervision to do this safely. That is a duty under work health and safety law in Australia and under the Health and Safety at Work Act 2015 in New Zealand. $t$),
      ('SB5', 'introduction-to-drying-educational-and-institutional-sites',
       $t$You do not switch off, open or work on a distribution board. That is a licensed electrician's job.$t$,
       $t$On educational and institutional sites, you do not switch off a distribution board yourself, even from the front, because one board can feed equipment and experiments you cannot see. A licensed electrician arranged with the site does that. Only a licensed electrician takes off a board's safety panel or works on its wiring.$t$)
    ) AS v(ref, slug, old_text, new_text);
  ALTER TABLE lesson_wording ADD COLUMN lesson_id uuid;

  -- Lock the courses, then their lessons, the order the course editor uses.
  PERFORM 1 FROM lms_courses WHERE slug IN (
      'air-movers-for-professional-restoration-specs-selection-on-site-assessment',
      'introduction-to-drying-educational-and-institutional-sites',
      'introduction-to-water-extraction-methods',
      'water-damage-essentials',
      'water-damage-restoration-fundamentals'
    ) ORDER BY slug FOR UPDATE;
  GET DIAGNOSTICS found = ROW_COUNT;
  IF found <> 5 THEN
    RAISE EXCEPTION 'Stopped: expected 5 courses, found %. Nothing was saved.', found;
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

  -- Only the explanation of one quiz question changes. Its question, options and right answer stay.
  UPDATE lms_quiz_questions q
    SET explanation = $t$Water and 230 V mains can kill. Nobody enters the water until the supply is off and a licensed electrician has confirmed it. Use the switches on the front of a switchboard only if you are trained and authorised and meet every condition in the lesson. Otherwise, leave it to a licensed electrician.$t$
    FROM lms_quizzes z JOIN lms_courses c ON c.id = z.course_id
    WHERE q.quiz_id = z.id AND z.id = '618e4230-aa48-4ed6-977b-2389f20971e2'::uuid
      AND c.slug = 'water-damage-restoration-fundamentals'
      AND q.question_text = $t$There is standing water near a live 230 V power board. What do you do first?$t$
      AND q.correct_index = 2
      AND (SELECT array_agg(coalesce(e.v ->> 'text', e.v #>> '{}') ORDER BY e.n)
           FROM jsonb_array_elements(CASE WHEN jsonb_typeof(q.options) = 'array' THEN q.options ELSE '[]'::jsonb END) WITH ORDINALITY AS e(v, n))
        = ARRAY[$t$Reach in and unplug the leads quickly before the water spreads$t$, $t$Start extracting the water immediately, keeping well clear of the board$t$, $t$Keep everyone out until an electrician confirms the power is off$t$, $t$Throw a dry towel over the board and carry on working$t$]
      AND q.explanation = $t$Water and 230 V mains can kill. Nobody enters the water until the supply is off and a licensed electrician has confirmed it. Switch off at the board yourself only if you can reach it dry-footed and there is no chance water has got into it.$t$;
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 1 THEN
    RAISE EXCEPTION 'Stopped: the quiz question matched % rows, expected 1. Nothing was saved.', changed;
  END IF;

  -- A second copy that already holds this wording would leave the undo unable to tell the two apart.
  SELECT count(*) INTO changed
    FROM lms_quiz_questions q JOIN lms_quizzes z ON z.id = q.quiz_id JOIN lms_courses c ON c.id = z.course_id
    WHERE z.id = '618e4230-aa48-4ed6-977b-2389f20971e2'::uuid AND c.slug = 'water-damage-restoration-fundamentals'
      AND q.question_text = $t$There is standing water near a live 230 V power board. What do you do first?$t$ AND q.correct_index = 2 AND q.explanation = $t$Water and 230 V mains can kill. Nobody enters the water until the supply is off and a licensed electrician has confirmed it. Use the switches on the front of a switchboard only if you are trained and authorised and meet every condition in the lesson. Otherwise, leave it to a licensed electrician.$t$
      AND (SELECT array_agg(coalesce(e.v ->> 'text', e.v #>> '{}') ORDER BY e.n)
             FROM jsonb_array_elements(CASE WHEN jsonb_typeof(q.options) = 'array' THEN q.options ELSE '[]'::jsonb END) WITH ORDINALITY AS e(v, n)) = ARRAY[$t$Reach in and unplug the leads quickly before the water spreads$t$, $t$Start extracting the water immediately, keeping well clear of the board$t$, $t$Keep everyone out until an electrician confirms the power is off$t$, $t$Throw a dry towel over the board and carry on working$t$];
  IF changed <> 1 THEN
    RAISE EXCEPTION 'Stopped: the quiz question now has % copies with the same wording, expected 1. Nothing was saved.', changed;
  END IF;

  RAISE NOTICE 'Switchboard front use: % passages and 1 quiz explanation changed.', done;
END $do$;
