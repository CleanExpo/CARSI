// The "stub" the course-status red runs use: it exports the same names as scripts/course-status.mjs
// and prints PASS for every step and exits 0, whatever the repository looks like. A test that
// still passes against this file cannot fail, so it is not a test. COURSE_STATUS_UNDER_TEST points
// the suite at it.
export const STEP_NAMES = ['Lock', 'Doctor', 'Inputs committed', 'Pushed', 'CI on HEAD', 'Draft PR'];
export async function computeStatus() {
  return { header: 'course-status stub', steps: STEP_NAMES.map((name, i) => ({ n: i + 1, name, state: 'PASS', detail: 'stub' })), info: [] };
}
export async function main() {
  console.log('course-status stub');
  STEP_NAMES.forEach((name, i) => console.log(`PASS     ${i + 1} ${name}: stub`));
  return 0;
}
await main();
