-- GP-912: which send a submission is waiting on, when it was handed over, and whether the row was
-- written since sends were tracked. Additive: no existing row is changed, and older code ignores it.
ALTER TABLE "lms_iicrc_cec_submissions"
  ADD COLUMN "attempt_id" UUID,
  ADD COLUMN "handed_over_at" TIMESTAMPTZ(6),
  ADD COLUMN "send_tracked" BOOLEAN NOT NULL DEFAULT false;
