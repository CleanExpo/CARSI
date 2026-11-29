# Request for Rana: course data for the 16 CEC renewals

**From Phill, 29/11/2026 (DECISIONS #57).** Read-only queries against the production database.
Change nothing, and do not publish anything as part of this. The approvals expire on
**18 January 2027**, so please send the results back within the week.

## Part 1: find the 4 courses missing from the live site (batch B)

These 4 hold an IICRC CEC approval, but their pages show "Course Not Found":
`introduction-to-drying-techniques-and-equipment`, `introduction-to-mould-identification-and-remediation`,
`introduction-to-porous-materials-drying`, `introduction-to-psychrometry-and-the-drying-process`.

```sql
SELECT id, slug, title, status, is_published
FROM lms_courses
WHERE slug ILIKE '%drying-techniques%' OR slug ILIKE '%mould-identification%'
   OR slug ILIKE '%porous-materials%' OR slug ILIKE '%psychrometry%'
   OR title ILIKE '%psychrometry%' OR title ILIKE '%porous%'
   OR title ILIKE '%mould identification%' OR title ILIKE '%drying techniques%';
```

Send back every row (slug, title, status, is_published). If a course exists, also run Part 2 for it.

## Part 2: curriculum and quiz for each course

Run once per slug: the 12 below (batch A), plus any of the 4 found in Part 1. Replace `<slug>`.

Batch A slugs (all start with `introduction-to-`): `advanced-drying-equipment-and-methods`,
`applied-structural-drying`, `basic-carpet-cleaning-and-drying`, `odour-control-and-removal-techniques`,
`safety-procedures-for-water-damage-work`, `structural-drying-concepts`,
`using-personal-protective-equipment`, `water-damage-estimating`, `water-damage-in-commercial-buildings`,
`water-damage-principles`, `water-damage-restoration`, `water-extraction-methods`.

**Modules and lessons, in order:**

```sql
SELECT m.order_index AS module_no, m.title AS module,
       l.order_index AS lesson_no, l.title AS lesson, l.duration_minutes
FROM lms_courses c
JOIN lms_modules m ON m.course_id = c.id
LEFT JOIN lms_lessons l ON l.module_id = m.id
WHERE c.slug = '<slug>'
ORDER BY m.order_index, l.order_index;
```

**Quiz (assessment):**

```sql
SELECT q.title, q.pass_percentage, COUNT(qq.id) AS question_count
FROM lms_courses c
JOIN lms_quizzes q ON q.course_id = c.id
LEFT JOIN lms_quiz_questions qq ON qq.quiz_id = q.id
WHERE c.slug = '<slug>'
GROUP BY q.id, q.title, q.pass_percentage;
```

## What to send back

One CSV or spreadsheet per course (or one file with a `slug` column) containing the module and
lesson rows and the quiz row. A course with no quiz row: say so, because the renewal states how
learners are assessed.
