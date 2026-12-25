-- CARSI · 08 · CHANGES DATA · Correct nine safety statements in the PPE course
-- Database: DigitalOcean managed Postgres "carsi-db".
-- Row numbers match the founder's review document. Row 5 (helmet types) is left out until it is
-- checked against a licensed copy of AS/NZS 1801. Do not run before the founder approves the wording.
-- Undo: run db/ops/write/09-revert-ppe-wording-corrections.sql.
-- Changes only lms_lessons.content_body on 5 lessons of
-- introduction-to-using-personal-protective-equipment. No course hours, credits, quiz,
-- enrolment or learner progress is touched.
-- All-or-nothing: each old passage must appear exactly once, or the run stops and saves
-- nothing. A passage that already holds the new wording is skipped, so a second run is harmless.
DO $do$
DECLARE
  r record;
  body text;
  found integer;
  changed integer := 0;
BEGIN
  FOR r IN
    SELECT * FROM (VALUES
      (1, '43f53d14-9c32-42aa-836f-f5faf4cf4752'::uuid,
       $t$step up to a P3, which filters at 99.95%. And if you are doing extended work in a contained area, a half-face respirator with replaceable P100 cartridges will give you better protection and significantly more comfort over a long shift.$t$,
       $t$step up to a P3, which filters up to 99.95% of particles. You only get P3 protection when the P3 filter is fitted to a full-face respirator. For longer work in a contained area, a reusable half-face respirator with P2 filters can be more comfortable. If there are also chemical vapours, you need a cartridge rated for that chemical as well, because particle filters do not stop gases or vapours.$t$),
      (2, '43f53d14-9c32-42aa-836f-f5faf4cf4752'::uuid,
       $t$Your P2 or P3 respirator, fitted correctly, is the only appropriate choice for that environment.$t$,
       $t$For the mould, you need a P2 or P3 respirator that has been fit tested on you. For the wall sheeting, a better mask is not the answer. Stop, do not disturb it, keep people away, and have it assessed by a competent person before any work goes on.$t$),
      (3, '43f53d14-9c32-42aa-836f-f5faf4cf4752'::uuid,
       $t$the specific hazard in front of you.</p><p>Fit-check is the step that gets skipped$t$,
       $t$the specific hazard in front of you.</p><p>A fit test and a fit check are different. A fit test is done by a trained person and proves that a particular make, model and size seals on your face. You need one before you first use a tight-fitting respirator, when you change make or model, and when your face changes. Repeat it every year. A fit check is the quick check you do yourself every time you put it on. It does not replace the fit test.</p><p>Fit-check is the step that gets skipped$t$),
      (4, '43f53d14-9c32-42aa-836f-f5faf4cf4752'::uuid,
       $t$Replace your P2 when breathing resistance increases noticeably, when it becomes wet from sweat, when you can smell chemical breakthrough, or when the manufacturer's recommended replacement interval is reached, whichever of those comes first.$t$,
       $t$Replace your P2 when breathing gets noticeably harder, when it is wet or damaged, or when the manufacturer's instructions say so, whichever comes first. If you can smell a chemical through it, leave the area. A new P2 will not fix that, because a P2 stops particles, not vapours.$t$),
      (6, '64e7f3e5-a120-4042-9d59-56e9ea5cec91'::uuid,
       $t$Most helmets have a three-year service life from first use and a five-year shelf life from manufacture.$t$,
       $t$Follow the replacement date on the maker's label. As a guide, a shell lasts about three years from the date of issue and the harness about two. Heat, sunlight and rough use shorten that.$t$),
      (7, '7ecbe325-8258-4e04-86a7-bec0edfe5066'::uuid,
       $t$Gloves go over the coverall cuff, not under it, and if the task involves significant splash or immersion risk, tape the interface.$t$,
       $t$For sewage, dirty water and mould, gloves go over the coverall cuff. Tape the join if there is a splash risk. Asbestos work is different: there the coverall cuff goes over the glove and is taped. Follow the site procedure for the hazard.$t$),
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
       $t$run through the basics. In the transition zone, take off the gloves and coveralls inside out, bag them as contaminated waste and clean your hands. Take the goggles off by the strap. Take the respirator off last, by its straps, then wash your hands. Wipe down and store the eye protection, helmet and hearing protection.$t$)
    ) AS v(row_no, lesson_id, old_text, new_text)
  LOOP
    SELECT content_body INTO body FROM lms_lessons WHERE id = r.lesson_id FOR UPDATE;
    IF body IS NULL THEN
      RAISE EXCEPTION 'Stopped: lesson for row % was not found. Nothing was saved.', r.row_no;
    END IF;
    found := (length(body) - length(replace(body, r.old_text, ''))) / length(r.old_text);
    IF found = 0 AND position(r.new_text IN body) > 0 THEN
      CONTINUE;
    END IF;
    IF found <> 1 THEN
      RAISE EXCEPTION 'Stopped: row % found its passage % times, expected 1. Nothing was saved.', r.row_no, found;
    END IF;
    UPDATE lms_lessons SET content_body = replace(body, r.old_text, r.new_text) WHERE id = r.lesson_id;
    changed := changed + 1;
  END LOOP;
  RAISE NOTICE 'PPE wording: % passage(s) changed.', changed;
END $do$;
