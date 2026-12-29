/**
 * What a test expects the approvals register to say, read straight from data/seed/cec-approvals.json.
 *
 * A test that takes its list from the code it is testing passes when that code loses a course. One
 * that expects a fixed number fails when a hold or a renewal is recorded. Compare the whole set with
 * this one instead. It shares nothing with the site's readers on purpose: do not import them here.
 */
import { readFileSync } from 'node:fs';

// From the repository root, where every suite runs. A module URL is not a file under jsdom.
const register = JSON.parse(readFileSync('data/seed/cec-approvals.json', 'utf8'));

/** Slugs whose entry says "approved", sorted. Throws rather than let a test pass on nothing. */
export const RECORDED_APPROVED = register.approvals
  .filter((entry) => entry.status === 'approved')
  .map((entry) => entry.slug)
  .sort();

if (RECORDED_APPROVED.length === 0) throw new Error('the register lists no approved course');
