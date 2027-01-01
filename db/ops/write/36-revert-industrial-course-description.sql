-- CARSI · 36 · CHANGES DATA · UNDO Industrial and manufacturing sites course: description (GP-524)
-- WORDING: not yet approved by the owner. A live run needs its own approval from the owner.
-- The live page says the course is for healthcare facility managers. It is for industrial sites.
-- Puts back the description that file 35 replaced.
-- Changes only lms_courses.description and updated_at, one row. The whole stored description must match the
-- one below. Any other state stops the run and saves nothing. The database itself has not been read.
DO $do$
DECLARE
  changed integer;
BEGIN
  UPDATE lms_courses SET description = $t$This course aims to equip healthcare facility managers and emergency response teams with essential strategies for managing facility disruptions and maintaining regulatory compliance. Participants will learn to minimise operational, financial, and reputational risks through moisture control, microbial prevention, and quality standards maintenance.
Key topics include business interruption management, equipment protection, regulatory updates, and clearance certification.
By implementing containment, ventilation, and air quality monitoring, facilities can enhance safety, protect sensitive equipment, and ensure smooth, compliant operations during emergencies.$t$, updated_at = now()
    WHERE slug = 'introduction-to-drying-industrial-and-manufacturing-sites'
      AND description = $t$This course is for facility managers, maintenance teams, cleaners and restoration technicians who deal with water damage at factories and industrial sites. You'll learn how flooding affects production, how to communicate hazards on site, and how to plan drying for complex materials and equipment. It also covers recommissioning, air quality, and when to bring in licensed trades and other specialists.$t$;
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 1 THEN
    RAISE EXCEPTION 'Stopped: industrial course description matched % rows, expected 1. Nothing was saved.', changed;
  END IF;
  RAISE NOTICE 'Industrial course description restored to the earlier wording.';
END $do$;
