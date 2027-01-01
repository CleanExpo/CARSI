/**
 * IICRC CEC submission-pack generator (C2 of the IICRC-compliance spec).
 *
 * Emits the per-course submission pack the IICRC's CEC course-approval process asks for
 * (submission address: CECCourse@iicrcnet.org — iicrc.org FAQ / restorationindustry.org):
 * provider name & website, course title, dates & duration, summary & learning objectives,
 * instructor, point of contact, and a supporting-documentation list. Everything comes from
 * `data/seed/courses-catalog.json`; nothing here creates a CEC claim — approval is recorded
 * afterwards by the founder in `data/seed/cec-approvals.json` (the SSOT, `npm run check:cec`).
 *
 *   npx tsx scripts/generate-cec-submission.ts <course-slug>
 *   npx tsx scripts/generate-cec-submission.ts <course-slug> --out /path/to/pack.md
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { CatalogCourse, CoursesCatalogFile } from '../src/lib/seed/courses-catalog-types';
import { IICRC_APPROVED_CEC_PROVIDER } from '../src/lib/iicrc/approved-wording';
import { cecCreditWindows, cecWindowCovering, getCecApproval } from '../src/lib/seed/cec-approvals';
import { isEntryPoint } from './lib/is-entry-point.mjs';
import { resolveDurationHours } from '../src/lib/seed/cec-hours';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CATALOG_PATH = join(ROOT, 'data', 'seed', 'courses-catalog.json');

/** As registered with the IICRC (CEC Provider Directory, checked 26/11/2026; DECISIONS #56). */
const PROVIDER_NAME = 'Cleaning and Restoration Science Institute (CARSI)';
const PROVIDER_STANDING = `${IICRC_APPROVED_CEC_PROVIDER}, listed in the IICRC CEC Provider Directory`;
const PROVIDER_WEBSITE = 'https://www.carsi.com.au';
const POINT_OF_CONTACT = 'CARSI Support — support@carsi.com.au';

function stripHtml(s: string): string {
  return s
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function firstParagraph(s: string | null | undefined, maxLen = 900): string | null {
  if (!s?.trim()) return null;
  const text = stripHtml(s);
  const para = text.split(/\n\s*\n/)[0] ?? text;
  return para.length > maxLen ? `${para.slice(0, maxLen).trimEnd()}…` : para;
}

/** Approval dates are UTC days; "prepared on" is the day in Brisbane. */
function formatAuDate(d: Date, timeZone = 'UTC'): string {
  return d.toLocaleDateString('en-AU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone,
  });
}

export function buildPack(course: CatalogCourse, instructorName: string | null): string {
  const durationHours = resolveDurationHours({
    durationHours: course.durationHours,
    shortDescription: course.shortDescription,
    description: course.description,
  });
  // No CEC quantity is derived here, deliberately. CLAUDE.md makes CEC fail-closed: a course
  // carries a credit only from an approval recorded in data/seed/cec-approvals.json, or an
  // explicit founder-set positive cecHours. Deriving one from duration is the exact inference
  // path deleted from resolveCecHours on 2026-07-09; it survived in this script until the
  // independent review of 364b996e found it. Duration is a verified fact and is still stated;
  // the credit that would follow from it is the IICRC's to determine, not CARSI's to assert.

  const summary =
    firstParagraph(course.shortDescription) ??
    firstParagraph(course.description) ??
    'TBC — founder to supply a course summary.';

  const objectives: string[] = [];
  for (const mod of course.modules ?? []) {
    const lessonTitles = (mod.lessons ?? [])
      .slice()
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((l) => l.title)
      .filter(Boolean);
    objectives.push(
      `Module — ${mod.title}${lessonTitles.length > 0 ? `: ${lessonTitles.join('; ')}` : ''}`
    );
  }

  const registryEntry = getCecApproval(course.slug);
  const now = new Date();
  const today = formatAuDate(now, 'Australia/Brisbane');
  // The dates decide, never `status` alone: a course on hold or waiting for its renewal keeps its
  // earlier approvals in `priorPeriods`, and an "approved" one may have ended or not started yet.
  // A course that has ever held an approval is a RENEWAL. Calling it a first submission would
  // misstate its history to the IICRC.
  const windows = cecCreditWindows(registryEntry).map((w) => ({
    ...w,
    when:
      now.getTime() >= w.to ? 'ended' : now.getTime() < w.from ? 'not started yet' : 'in force now',
    text: `${w.approvedHours} CEC hour(s), ref ${w.iicrcReference}, ${formatAuDate(new Date(w.from))} to ${formatAuDate(new Date(w.to))}`,
  }));
  const renewal = windows.length > 0;
  const current = cecWindowCovering(registryEntry, now);
  const history = windows.map((w) => `${w.text} (${w.when})`).join('; ');

  return `# IICRC CEC Course Approval ${renewal ? 'Renewal' : 'Submission'} — ${course.title}

Prepared ${today} for submission to **CECCourse@iicrcnet.org**.

## 1. Provider name and website

- **Provider:** ${PROVIDER_NAME}, as registered with the IICRC
- **Standing:** ${PROVIDER_STANDING}
- **Website:** ${PROVIDER_WEBSITE}

## 2. Course title

- **Title:** ${course.title}
- **Catalogue slug:** \`${course.slug}\`
- **Level:** ${course.level ?? 'All levels'}
- **Category:** ${course.category ?? 'Restoration / cleaning continuing education'}

## 3. Dates and duration

- **Delivery:** online, self-paced (on demand) at ${PROVIDER_WEBSITE}
${
    renewal
      ? `- **Approvals on record:** ${history}. CARSI asks the IICRC to renew the approval.`
      : `- **Available from:** ${today} (submitted for approval before any CEC claim is made)`
  }
- **Duration:** ${
    durationHours != null
      ? `${durationHours} educational hour${durationHours === 1 ? '' : 's'}`
      : 'TBC — founder to confirm the educational (contact) hours'
  }
${
    renewal
      ? `- **CEC credit:** ${current ? `${current.approvedHours} CEC hour(s) approved until ${formatAuDate(new Date(current.to))}` : 'no approval is in force today, and none is claimed'}. CARSI asks the IICRC to confirm the credit on renewal. CARSI shows CEC hours for this course only while an approval is in force.`
      : '- **CEC credit:** none claimed. CARSI asks the IICRC to determine the credit for the duration stated above. No CEC value is published for this course on any surface until an approval is recorded in `data/seed/cec-approvals.json`.'
  }

## 4. Course summary and learning objectives

**Summary.** ${summary}

**Learning objectives / curriculum outline.**

${objectives.length > 0 ? objectives.map((o) => `- ${o}`).join('\n') : '- TBC — founder to supply learning objectives.'}

## 5. Instructor

- ${instructorName && instructorName !== 'CARSI Catalog' ? instructorName : 'TBC — founder to nominate the delivering instructor (catalogue lists the system instructor)'}

## 6. Point of contact

- ${POINT_OF_CONTACT}

## 7. Supporting documentation

- Full course curriculum export (modules and lessons) from the CARSI LMS
- Learning-objective map (section 4 above)
- Assessment/quiz outline demonstrating learner evaluation

---

Registry status for this course: ${
    registryEntry
      ? `**${registryEntry.status}**${history ? ` — ${history}` : ''}`
      : '**not_submitted** (no entry in data/seed/cec-approvals.json yet)'
  }.
On IICRC approval, the founder records {slug, status: "approved", approvedHours, approvedAt,
expiresAt, iicrcReference, evidence} in \`data/seed/cec-approvals.json\` — only then may the course
display CEC hours (validated by \`npm run check:cec\`). The approvedHours, approvedAt, expiresAt,
iicrcReference and evidence of any approval already on record are copied into \`priorPeriods\` unchanged first,
because learners' past credit is read from them.
`;
}

function main() {
  const args = process.argv.slice(2).filter((a) => a !== '--');
  const outFlag = args.indexOf('--out');
  let outPath: string | null = null;
  if (outFlag !== -1) {
    outPath = args[outFlag + 1] ?? null;
    if (!outPath || outPath.startsWith('-')) {
      console.error('--out needs a file name, so nothing was written.');
      process.exit(1);
    }
    args.splice(outFlag, 2);
  }
  const slug = args[0]?.trim();
  if (!slug || args.length > 1) {
    console.error('Usage: npx tsx scripts/generate-cec-submission.ts <course-slug> [--out <file>]');
    process.exit(1);
  }

  const catalog = JSON.parse(readFileSync(CATALOG_PATH, 'utf8')) as CoursesCatalogFile;
  const course = catalog.courses.find((c) => c.slug === slug);
  if (!course) {
    console.error(`Course slug "${slug}" not found in data/seed/courses-catalog.json.`);
    console.error(`Known slugs:\n${catalog.courses.map((c) => `  ${c.slug}`).join('\n')}`);
    process.exit(1);
  }

  const instructor = catalog.instructors.find((i) => i.id === course.instructorId);
  const pack = buildPack(course, instructor?.fullName ?? null);

  if (outPath) {
    writeFileSync(outPath, pack, 'utf8');
    console.log(`Submission pack written to ${outPath}`);
  } else {
    console.log(pack);
  }
}

if (isEntryPoint(import.meta.url)) main();
