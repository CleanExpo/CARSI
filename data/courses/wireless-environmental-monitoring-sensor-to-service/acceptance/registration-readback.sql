-- GP-809 isolated registration acceptance; NOT a seeder or publication permission.
-- Run only against the guarded disposable native fixture, after native registration.
-- psql must use ON_ERROR_STOP=1. This transaction performs no persistent writes.
-- A draft practical intentionally fails: completion acceptance requires the approved
-- practical to be published IN THE ISOLATED FIXTURE, never in production here.
BEGIN TRANSACTION READ ONLY;
DO $gp809$
DECLARE
  cid uuid;
  qid constant uuid := 'a4840fc1-1c1b-4310-8560-7d8e329699a0';
  pid constant uuid := 'ad914854-a708-4f12-90f3-9c91fb6b63e1';
BEGIN
  SELECT id INTO STRICT cid FROM lms_courses
    WHERE slug = 'wireless-environmental-monitoring-sensor-to-service';
  IF cid <> '68e9ad35-4062-4fcf-80bb-9a943bb591d9'::uuid THEN
    RAISE EXCEPTION 'GP809: exact source course ID required';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM lms_courses WHERE id=cid AND cec_hours=0
      AND is_published IS FALSE AND status='draft') THEN
    RAISE EXCEPTION 'GP809: fixture must retain unpublished zero-CEC draft course';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM lms_courses WHERE id=cid
      AND instructor_id='a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'::uuid
      AND title='Wireless Environmental Monitoring: From Sensor to Service'
      AND price_aud=55.00 AND is_free IS FALSE) THEN
    RAISE EXCEPTION 'GP809: catalogue instructor/title/price/free parity required';
  END IF;
  IF (SELECT count(*) FROM lms_modules WHERE course_id=cid) <> 8 THEN
    RAISE EXCEPTION 'GP809 D59: exactly eight modules required';
  END IF;
  IF (SELECT count(*) FROM lms_quizzes WHERE course_id=cid) <> 1
      OR NOT EXISTS (SELECT 1 FROM lms_quizzes WHERE id=qid AND course_id=cid
        AND pass_percentage=80 AND attempts_allowed=3) THEN
    RAISE EXCEPTION 'GP809 D60: exact final quiz ID and policy required; no extra graded quizzes';
  END IF;
  IF (SELECT count(*) FROM lms_quiz_questions WHERE quiz_id=qid) <> 24
      OR EXISTS (SELECT 1 FROM lms_quiz_questions WHERE quiz_id=qid
        AND (points<>1 OR jsonb_array_length(options::jsonb)<>4
          OR correct_index NOT BETWEEN 0 AND 3 OR length(coalesce(explanation,''))<20)) THEN
    RAISE EXCEPTION 'GP809 D60: 24 explained one-point four-option questions required';
  END IF;
  IF (SELECT count(*) FROM lms_practical_assessments WHERE course_id=cid) <> 1
      OR NOT EXISTS (SELECT 1 FROM lms_practical_assessments WHERE id=pid
        AND course_id=cid AND is_published IS TRUE AND pass_threshold=80) THEN
    RAISE EXCEPTION 'GP809: exact published practical ID required in isolated fixture';
  END IF;
  IF (SELECT count(*) FROM lms_rubric_criteria WHERE assessment_id=pid) <> 6
      OR (SELECT sum(max_points) FROM lms_rubric_criteria WHERE assessment_id=pid) <> 100
      OR (SELECT array_agg(order_index ORDER BY order_index) FROM lms_rubric_criteria
          WHERE assessment_id=pid AND critical IS TRUE) IS DISTINCT FROM ARRAY[1,3,4]
      OR EXISTS (SELECT 1 FROM lms_rubric_criteria WHERE assessment_id=pid
          AND critical IS TRUE AND max_points<>20) THEN
    RAISE EXCEPTION 'GP809: safety, data integrity and honest communication must remain critical';
  END IF;
END
$gp809$;
SELECT id AS course_id, slug, status, is_published FROM lms_courses
 WHERE slug='wireless-environmental-monitoring-sensor-to-service';
SELECT id AS quiz_id, pass_percentage, attempts_allowed FROM lms_quizzes
 WHERE id='a4840fc1-1c1b-4310-8560-7d8e329699a0';
SELECT id AS practical_id, is_published, pass_threshold FROM lms_practical_assessments
 WHERE id='ad914854-a708-4f12-90f3-9c91fb6b63e1';
SELECT order_index, label, critical, max_points FROM lms_rubric_criteria
 WHERE assessment_id='ad914854-a708-4f12-90f3-9c91fb6b63e1' ORDER BY order_index;
ROLLBACK;
