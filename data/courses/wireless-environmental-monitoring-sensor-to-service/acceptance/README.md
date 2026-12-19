# GP-809 isolated acceptance — NOT RUN

This is source-authored acceptance, not a registration, publication or release receipt.
Storage Unit must be mounted and the existing storage guard must return zero before
any database, build or full-test execution. Use only the native migrated disposable
loopback PostgreSQL fixture with CARSI_PG_DISPOSABLE=1. Never supply production
credentials. Native pg-global-setup and pgSuiteTarget remain in force.

From the repository root, after those prerequisites:

```sh
source /Users/phill-mac/.config/ccw-external-storage.env
node data/courses/wireless-environmental-monitoring-sensor-to-service/acceptance/run-native-acceptance.mjs
```

The fixture refuses existing source course, quiz or practical IDs and never upserts
over another owner. It registers the source modules/lessons and assessments inside
an atomic fixture transaction, uses the native quiz-question writer, then reads back
the exact course/quiz/practical IDs and rubric critical flags. It keeps the course
unpublished and activates the practical only inside the disposable fixture.
The native completion service must refuse lessons alone, failed quiz, missing,
pending or failed practical; both passed assessments must complete. Additional
readback negatives cover extra graded quizzes, unpublished practical, missing
critical flag and missing quiz. There is no checkout or payment call.

D59/D60 remain eight modules, one 24-question final at 80% (20 pass, 19 fail), and
ungraded inline checks. Existing Done AC2/AC3 also enforce the source layout.

Limits: this deliberately isolated fixture does not prove a production importer,
admin grading UI, checkout, certificate download, or browser learner journey.
Pending submissions are reviewed through native reviewSubmission and gradeRubric. Each critical criterion separately receives zero while the others receive full marks:80/100 must persist FAILED. Full marks must persist PASSED; an eligible review must trigger native completion. These are automated fixture reviews, not human assessments. Only IICRC and lifecycle-notification transport boundaries are mocked.
The readback SQL is an acceptance guard, not a change to the production publish
route. Legacy zero-CEC completion policy is unchanged. Live import/publication is
forbidden until native registration, publication acceptance, independent reviews
and Phill's approval are genuinely satisfied. Course evidence withdrawal is not
TRD/SME approval. No learner timing has been recorded.

The runner requires the exact single fixture in a successful Vitest JSON report and rejects skipped, pending, todo, empty or missing results. Catalogue instructor/title/AUD55/isFree parity and native GST-inclusive5500-cent/500-cent checks are required; wrong price and instructor are negative controls. No DB execution evidence exists yet.
