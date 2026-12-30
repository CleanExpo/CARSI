-- GP-912: which send a submission is waiting on, when it was handed over, and when the
-- code that tracks sends last wrote the row. Additive: no existing row is changed, and older code ignores it.
ALTER TABLE "lms_iicrc_cec_submissions"
  ADD COLUMN "attempt_id" UUID,
  ADD COLUMN "handed_over_at" TIMESTAMPTZ(6),
  ADD COLUMN "tracked_at" TIMESTAMPTZ(6);
