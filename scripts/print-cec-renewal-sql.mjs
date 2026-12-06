#!/usr/bin/env node
/**
 * Prints read-only SQL from docs/cec-submissions/renewals-2027-01-18/rana-request.md
 * (Phill, 29 Nov 2026 / DECISIONS #57). Run outputs locally; paste results to Phill.
 */

const BATCH_A = [
  'introduction-to-advanced-drying-equipment-and-methods',
  'introduction-to-applied-structural-drying',
  'introduction-to-basic-carpet-cleaning-and-drying',
  'introduction-to-odour-control-and-removal-techniques',
  'introduction-to-safety-procedures-for-water-damage-work',
  'introduction-to-structural-drying-concepts',
  'introduction-to-using-personal-protective-equipment',
  'introduction-to-water-damage-estimating',
  'introduction-to-water-damage-in-commercial-buildings',
  'introduction-to-water-damage-principles',
  'introduction-to-water-damage-restoration',
  'introduction-to-water-extraction-methods',
];

const part1 = `-- Part 1: locate batch B (read-only)
SELECT id, slug, title, status, is_published
FROM lms_courses
WHERE slug ILIKE '%drying-techniques%' OR slug ILIKE '%mould-identification%'
   OR slug ILIKE '%porous-materials%' OR slug ILIKE '%psychrometry%'
   OR title ILIKE '%psychrometry%' OR title ILIKE '%porous%'
   OR title ILIKE '%mould identification%' OR title ILIKE '%drying techniques%';
`;

const moduleLesson = (slug) => `-- Modules/lessons: ${slug}
SELECT m.order_index AS module_no, m.title AS module,
       l.order_index AS lesson_no, l.title AS lesson, l.duration_minutes
FROM lms_courses c
JOIN lms_modules m ON m.course_id = c.id
LEFT JOIN lms_lessons l ON l.module_id = m.id
WHERE c.slug = '${slug}'
ORDER BY m.order_index, l.order_index;
`;

const quiz = (slug) => `-- Quiz: ${slug}
SELECT q.title, q.pass_percentage, COUNT(qq.id) AS question_count
FROM lms_courses c
JOIN lms_quizzes q ON q.course_id = c.id
LEFT JOIN lms_quiz_questions qq ON qq.quiz_id = q.id
WHERE c.slug = '${slug}'
GROUP BY q.id, q.title, q.pass_percentage;
`;

console.log(part1);
console.log('\n-- Part 2: batch A + any batch B slugs from Part 1\n');
for (const slug of BATCH_A) {
  console.log(moduleLesson(slug));
  console.log(quiz(slug));
  console.log('');
}