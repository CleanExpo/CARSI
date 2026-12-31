-- GP-912: which send a submission is waiting on, when it was handed over, when the code that tracks
-- sends last wrote the row, and what each report stated. Additive: no existing row is changed.
ALTER TABLE "lms_iicrc_cec_submissions"
  ADD COLUMN "attempt_id" UUID,
  ADD COLUMN "handed_over_at" TIMESTAMPTZ(6),
  ADD COLUMN "tracked_at" TIMESTAMPTZ(6);

ALTER TABLE "lms_iicrc_cec_communications" ADD COLUMN "reported" JSONB;

-- Older code does not know "unconfirmed", and can be part-way through a send of its own while a
-- release is going out or after one is rolled back. Before it sends, it marks the row "pending" and
-- then writes the email's text, and it never writes tracked_at. Both writes are refused once the
-- report has gone or may have gone, so its send stops there. Its other edits still work.
CREATE FUNCTION "keep_iicrc_send_settled"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'IICRC submission % has been sent, or may have been and must be checked first', OLD.id
    USING ERRCODE = 'check_violation';
END;
$$;

CREATE TRIGGER "keep_iicrc_send_settled"
  BEFORE UPDATE ON "lms_iicrc_cec_submissions"
  FOR EACH ROW
  WHEN (
    OLD."status" IN ('unconfirmed', 'sent')
    AND NEW."tracked_at" IS DISTINCT FROM NEW."updated_at"
    AND (
      NEW."status" <> OLD."status"
      OR NEW."email_text_body" IS DISTINCT FROM OLD."email_text_body"
    )
  )
  EXECUTE FUNCTION "keep_iicrc_send_settled"();
