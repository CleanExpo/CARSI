-- CARSI · 26 · CHANGES DATA · UNDO Applied Structural Drying short description, set 5 item 7f
-- WORDING: approved by the owner on 30/12/2026. A live run needs its own approval from the owner. Checked by AI only.
-- Kept apart from the lesson corrections so that a mismatch here cannot stop the safety wording.
-- File 14 corrected the long description only. The live page still shows the earlier sentence, and the page
-- code takes it from short_description. The database itself has not been read.
-- Changes only lms_courses.short_description, one row. Any other state stops the run and saves nothing.
DO $do$
DECLARE
  changed integer;
BEGIN
  UPDATE lms_courses SET short_description = replace(short_description, $t$produce clear monitoring and documentation records for insurers and clients.$t$, $t$produce monitoring and documentation records that meet IICRC and insurance requirements.$t$)
    WHERE slug = 'introduction-to-applied-structural-drying'
      AND (length(short_description) - length(replace(short_description, $t$produce clear monitoring and documentation records for insurers and clients.$t$, ''))) = length($t$produce clear monitoring and documentation records for insurers and clients.$t$)
      AND strpos(short_description, $t$produce monitoring and documentation records that meet IICRC and insurance requirements.$t$) = 0;
  GET DIAGNOSTICS changed = ROW_COUNT;
  IF changed <> 1 THEN
    RAISE EXCEPTION 'Stopped: 7f short description matched % rows, expected 1. Nothing was saved.', changed;
  END IF;
  RAISE NOTICE 'Applied Structural Drying short description: earlier wording restored.';
END $do$;
