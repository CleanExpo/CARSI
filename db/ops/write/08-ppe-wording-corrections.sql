-- CARSI · 08 · CHANGES DATA · Correct nine safety statements in the PPE course
-- Database: DigitalOcean managed Postgres "carsi-db".
-- Row numbers match the founder's review document. Row 5 (helmet types) is left out until it is
-- checked against a licensed copy of AS/NZS 1801. Do not run before the founder approves the wording.
-- Undo: run db/ops/write/09-revert-ppe-wording-corrections.sql.
-- Changes only lms_lessons.content_body on 5 lessons of
-- introduction-to-using-personal-protective-equipment. No course hours, credits, quiz,
-- enrolment or learner progress is touched.
-- All-or-nothing: before anything is written, every lesson must belong to that course and hold
-- each old passage exactly once and its replacement not at all. Any other state stops the run and
-- saves nothing, including a second run, so a run that finishes always changed all ten passages.
DO $do$
DECLARE
  r record;
  body text;
  has_old integer;
  has_new integer;
  done integer := 0;
BEGIN
  CREATE TEMP TABLE ppe_wording ON COMMIT DROP AS
    SELECT * FROM (VALUES
      (1, '43f53d14-9c32-42aa-836f-f5faf4cf4752'::uuid,
       $t$step up to a P3, which filters at 99.95%. And if you are doing extended work in a contained area, a half-face respirator with replaceable P100 cartridges will give you better protection and significantly more comfort over a long shift.$t$,
       $t$step up to a P3, which has a higher filter rating than a P2. You only get P3 protection when the P3 filter is fitted to a full-face respirator. Keep the level of protection the risk assessment calls for through the whole job, even on a long shift. A reusable half-face respirator with P2 filters can be more comfortable, but only use one where the assessment allows P2. Particle filters do not stop gases or vapours. For those, the right cartridge depends on the chemical, how much of it is in the air and the oxygen level, so have that assessed first. Stay out if any of those is unknown.$t$),
      (2, '43f53d14-9c32-42aa-836f-f5faf4cf4752'::uuid,
       $t$Your P2 or P3 respirator, fitted correctly, is the only appropriate choice for that environment.$t$,
       $t$For the mould, you need a P2 or P3 respirator that has been fit tested on you. For the wall sheeting, a better mask is not the answer. Stop, do not disturb it, keep people away, and have it assessed by a competent person before any work goes on.$t$),
      (3, '43f53d14-9c32-42aa-836f-f5faf4cf4752'::uuid,
       $t$the specific hazard in front of you.</p><p>Fit-check is the step that gets skipped$t$,
       $t$the specific hazard in front of you.</p><p>A fit test and a fit check are different. A fit test is done by a trained person and proves that a particular make, model and size seals on your face. You need one before you first use each make, model, style and size of tight-fitting respirator, at least once a year after that, and whenever something could change the fit, such as weight change or dental work. A fit check is the quick check you do yourself every time you put it on. It does not replace the fit test.</p><p>Fit-check is the step that gets skipped$t$),
      (4, '43f53d14-9c32-42aa-836f-f5faf4cf4752'::uuid,
       $t$Replace your P2 when breathing resistance increases noticeably, when it becomes wet from sweat, when you can smell chemical breakthrough, or when the manufacturer's recommended replacement interval is reached, whichever of those comes first.$t$,
       $t$Replace your P2 when breathing gets noticeably harder, when it is wet or damaged, or when the manufacturer's instructions say so, whichever comes first. If you can smell a chemical through it, leave the area. A new P2 will not fix that, because a P2 stops particles, not vapours.$t$),
      (6, '64e7f3e5-a120-4042-9d59-56e9ea5cec91'::uuid,
       $t$Most helmets have a three-year service life from first use and a five-year shelf life from manufacture.$t$,
       $t$Follow the replacement date on the maker's label. As a guide, a shell lasts about three years from the date of issue and the harness about two. Heat, sunlight and rough use shorten that.$t$),
      (7, '7ecbe325-8258-4e04-86a7-bec0edfe5066'::uuid,
       $t$Gloves go over the coverall cuff, not under it, and if the task involves significant splash or immersion risk, tape the interface.$t$,
       $t$For sewage, dirty water and mould, gloves go over the coverall cuff. Tape the join if there is a splash risk. Asbestos work is different: there the coverall cuff goes over the glove, and a loose cuff is taped. Follow the site procedure for the hazard.$t$),
      (8, 'c0457674-408f-4594-89d5-8079f2beaffe'::uuid,
       $t$one of the P100 cartridges is slightly discoloured.$t$,
       $t$one of the combined particle and vapour cartridges is slightly discoloured.$t$),
      (8, 'c0457674-408f-4594-89d5-8079f2beaffe'::uuid,
       $t$The cost of a pair of P100 cartridges is nothing$t$,
       $t$The cost of a pair of cartridges is nothing$t$),
      (9, 'add62c68-73e6-44d2-ac95-c739da3bfd69'::uuid,
       $t$Gloves pulled over the coverall cuff instead of under it, leaving the wrist exposed.$t$,
       $t$Gloves that stop short of the coverall cuff, leaving the wrist exposed.$t$),
      (10, 'add62c68-73e6-44d2-ac95-c739da3bfd69'::uuid,
       $t$run through the basics: respirator removed and bagged or disposed of correctly, eye protection wiped down and stored in a case, helmet inspected and stowed, hearing protection in its container, coveralls removed in the transition zone and bagged as contaminated waste, gloves off last using the inside-out technique.$t$,
       $t$run through the basics. In the transition zone, take off the gloves and coveralls inside out, bag them as contaminated waste and clean your hands. Take the goggles off by the strap. Once you are in clean air, take the respirator off last, by its straps, then wash your hands. Put on fresh gloves to clean the goggles, respirator, helmet and hearing protection, store them once they are dry, then wash your hands again. If the job has its own decontamination procedure, follow that.$t$)
    ) AS v(row_no, lesson_id, old_text, new_text);

  FOR r IN SELECT * FROM ppe_wording LOOP
    SELECT l.content_body INTO body
    FROM lms_lessons l
    JOIN lms_modules m ON m.id = l.module_id
    JOIN lms_courses c ON c.id = m.course_id
    WHERE l.id = r.lesson_id
      AND c.slug = 'introduction-to-using-personal-protective-equipment'
    FOR UPDATE OF l;
    IF body IS NULL THEN
      RAISE EXCEPTION 'Stopped: lesson for row % is not in the PPE course. Nothing was saved.', r.row_no;
    END IF;
    has_old := (length(body) - length(replace(body, r.old_text, ''))) / length(r.old_text);
    has_new := (length(body) - length(replace(body, r.new_text, ''))) / length(r.new_text);
    IF has_old <> 1 OR has_new <> 0 THEN
      RAISE EXCEPTION 'Stopped: row % holds the passage % times and its replacement % times, expected 1 and 0. Nothing was saved.', r.row_no, has_old, has_new;
    END IF;
  END LOOP;

  FOR r IN SELECT * FROM ppe_wording LOOP
    UPDATE lms_lessons SET content_body = replace(content_body, r.old_text, r.new_text) WHERE id = r.lesson_id;
    done := done + 1;
  END LOOP;
  RAISE NOTICE 'PPE wording: % passages changed.', done;
END $do$;
