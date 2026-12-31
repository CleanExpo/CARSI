-- GP-912: which send a submission is waiting on, when it was handed over, when the code that tracks
-- sends last wrote the row, and what each report stated. Additive: no existing row is changed. It can
-- be run again safely.
--
-- To undo the guard, for example so an older release can retry failed reports after a rollback:
--   DROP TRIGGER "keep_iicrc_send_settled" ON "lms_iicrc_cec_submissions";
--   DROP FUNCTION "keep_iicrc_send_settled"();
--   DROP TRIGGER "keep_iicrc_send_marker" ON "lms_iicrc_cec_submissions";
--   DROP FUNCTION "keep_iicrc_send_marker"();
-- Leave the columns: they hold which reports may already have gone.
ALTER TABLE "lms_iicrc_cec_submissions"
  ADD COLUMN IF NOT EXISTS "attempt_id" UUID,
  ADD COLUMN IF NOT EXISTS "handed_over_at" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "tracked_at" TIMESTAMPTZ(6);

ALTER TABLE "lms_iicrc_cec_communications" ADD COLUMN IF NOT EXISTS "reported" JSONB;

-- Older code dates each write but leaves tracked_at as it was. Clear it then, so its write is never
-- taken for ours, even in the same millisecond. Triggers run in name order, so this one goes first.
CREATE OR REPLACE FUNCTION "keep_iicrc_send_marker"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW."tracked_at" := NULL;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS "keep_iicrc_send_marker" ON "lms_iicrc_cec_submissions";
CREATE TRIGGER "keep_iicrc_send_marker"
  BEFORE UPDATE OF "updated_at" ON "lms_iicrc_cec_submissions"
  FOR EACH ROW
  WHEN (NEW."tracked_at" IS NOT DISTINCT FROM OLD."tracked_at")
  EXECUTE FUNCTION "keep_iicrc_send_marker"();

-- Older code does not know "unconfirmed", never writes tracked_at, and can be part-way through a send
-- while a release is going out or after one is rolled back. To send, it first marks the row "pending"
-- with no email text, and then writes the text. Its other edits do not name these columns, so they
-- never come here. It is stopped:
--   1. at either step, once the report has gone or may have gone;
--   2. at the first step, when an earlier email for this report was made or tried. Its "failed" can
--      mean a timeout, so staff must look before another goes.
-- A first send by older code still works.
CREATE OR REPLACE FUNCTION "keep_iicrc_send_settled"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (
    OLD."status" IN ('unconfirmed', 'sent')
    AND (
      NEW."status" <> OLD."status"
      OR NEW."email_text_body" IS DISTINCT FROM OLD."email_text_body"
    )
  ) OR (
    NEW."status" = 'pending'
    AND NEW."email_text_body" IS NULL
    AND (
      OLD."status" = 'failed'
      OR OLD."email_text_body" IS NOT NULL
      OR OLD."provider_message_id" IS NOT NULL
      OR EXISTS (
        SELECT 1 FROM "lms_iicrc_cec_communications" c
        WHERE c."submission_id" = OLD."id"
          AND c."kind" = 'iicrc_submission'
          AND c."delivery_status" <> 'skipped'
          AND c."text_body" IS NOT NULL
      )
    )
  ) THEN
    RAISE EXCEPTION 'IICRC submission % has been sent, or may have been and must be checked first', OLD."id"
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS "keep_iicrc_send_settled" ON "lms_iicrc_cec_submissions";
CREATE TRIGGER "keep_iicrc_send_settled"
  BEFORE UPDATE OF "status", "email_text_body" ON "lms_iicrc_cec_submissions"
  FOR EACH ROW
  WHEN (NEW."tracked_at" IS DISTINCT FROM NEW."updated_at")
  EXECUTE FUNCTION "keep_iicrc_send_settled"();
