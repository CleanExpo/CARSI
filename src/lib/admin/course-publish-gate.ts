/**
 * Course publish gate (Linear GP-776).
 *
 * Founder rule (Phill, 22/11/2026): no AI-generated course goes live without the required
 * review and approval. AI cannot approve or publish a course, and generated content stays a
 * draft until it is reviewed and approved.
 *
 * A course may move to published only from `in_review`, and only when every check below
 * reports nothing:
 *   evidence    the course's evidence ledger passes the existing checker
 *               (scripts/check-evidence-ledger.mjs) with zero GAP rows, the `--max-gap=0` rule,
 *               and no schema, orphan, founder-only or CUT failure. A course with no ledger is
 *               not checked, so it is blocked.
 *   visuals     the Course Standard section 4.1 rule from scripts/check-course-visuals.mjs (a
 *               cover, plus a raster image and a course diagram in every teaching lesson),
 *               applied to the course as stored in the database, which is what learners see.
 *   compliance  the IICRC banned-phrase scan and the copied-standard-text scan used for course
 *               content (src/lib/course-kit), plus the GP-748 rule: a course that is not on the
 *               IICRC CEC approvals register carries no IICRC or CEC wording at all.
 *   assessment  a course on the IICRC CEC approvals register has a quiz that a learner can reach
 *               (a quiz lesson linking it). Completion of such a course needs a passed assessment
 *               (GP-432, enrollment-service requiredAssessmentsPassed), so without one no learner
 *               can ever finish it or get a certificate (GP-827: three paid learners stuck).
 *               The CEC test is the completion rule's own, resolveLmsCourseCecHours.
 *   approval    a named admin recorded an approval of exactly the current content
 *               (`courseContentSha256`). Any content change after the approval needs a new one.
 *
 * The ledger and visuals helpers are the CI checks' own exported functions, called here rather
 * than copied. Courses that were already published before this gate stay published; the gate
 * applies to transitions only.
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';

import { checkLedger } from '../../../scripts/check-evidence-ledger.mjs';
import {
  isCover,
  isDiagram,
  isLessonImage,
  lessonUrls,
} from '../../../scripts/check-course-visuals.mjs';
import { htmlToText } from '@/lib/course-kit/html-extract';
import { scanCourseForBannedPhrases } from '@/lib/course-kit/scaffold';
import { scanRelatedForStandardExcerpts } from '@/lib/course-kit/standards-excerpt';
import type { KitCourse } from '@/lib/course-kit/types';
import { isPublishedCourseStatus } from '@/lib/courses/course-status';
import { extractQuizIdFromLesson } from '@/lib/lms/quiz-from-lesson';
import { getCurrentCecApproval } from '@/lib/seed/cec-approvals';
import { needsAssessmentForCec } from '@/lib/server/course-cec-hours';

export type PublishGateCheck = 'workflow' | 'evidence' | 'visuals' | 'compliance' | 'assessment' | 'approval';

export type PublishBlocker = { check: PublishGateCheck; message: string };

export type PublishGateCourse = {
  slug: string;
  title: string;
  description: string | null;
  shortDescription: string | null;
  thumbnailUrl: string | null;
  meta?: unknown;
  level?: string | null;
  category?: string | null;
  iicrcDiscipline?: string | null;
  durationHours?: number | null;
  tags?: unknown;
  status: string | null;
  isPublished: boolean | null;
  modules: Array<{
    title: string;
    orderIndex: number;
    lessons: Array<{
      id: string;
      title: string;
      contentType: string;
      contentBody: string | null;
      orderIndex: number;
      isPreview: boolean;
      durationMinutes?: number | null;
      resources: unknown;
    }>;
  }>;
  quizzes: Array<{
    id: string;
    title: string;
    passPercentage: number;
    attemptsAllowed: number;
    questions: Array<{
      questionText: string;
      options: unknown;
      correctIndex: number;
      orderIndex: number;
      points: number;
      explanation: string | null;
    }>;
  }>;
};

export type RecordedApproval = {
  contentSha256: string;
  actorEmail: string;
  createdAt: Date;
};

/** Thrown by the admin write paths; the route returns the blockers to the admin UI. */
export class CoursePublishBlockedError extends Error {
  readonly blockers: PublishBlocker[];
  constructor(blockers: PublishBlocker[]) {
    super('COURSE_PUBLISH_BLOCKED');
    this.name = 'CoursePublishBlockedError';
    this.blockers = blockers;
  }
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LEDGER_LOCATIONS = ['v1-draft/evidence', 'v1/evidence', 'evidence'];
// GP-748: a course that is not IICRC CEC approved may carry no IICRC or CEC wording.
const IICRC_OR_CEC_RE = /\bIICRC\b|\bCECs?\b|Continuing Education Credit/i;

function stable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    return Object.fromEntries(
      Object.keys(value as Record<string, unknown>)
        .sort()
        .map((k) => [k, stable((value as Record<string, unknown>)[k])])
    );
  }
  return value ?? null;
}

// Optimiser bookkeeping kept in meta (src/lib/server/optimize-course-content.ts). Learners never
// see it; storing or discarding an optimiser draft is not a content change.
const OPERATIONAL_META_KEYS = new Set(['optimizeDraft', 'optimizeBefore', 'optimizeAppliedAt']);

function learnerMeta(meta: unknown): Record<string, unknown> | null {
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return null;
  const kept = Object.entries(meta as Record<string, unknown>).filter(([k]) => !OPERATIONAL_META_KEYS.has(k));
  // No learner-visible meta hashes the same as no meta at all.
  return kept.length > 0 ? Object.fromEntries(kept) : null;
}

/**
 * Everything a learner can see, in one place. The approval hash, the live-course content lock
 * and every compliance scan read this one projection, so a field cannot be approved without
 * being scanned, or scanned without being bound to the approval. `meta` is all of the course
 * meta (including the short-course delivery profile served to learners) minus optimiser
 * bookkeeping: unknown keys are included, not ignored. Left out on purpose: price, free flag,
 * CEC hours (register driven) and publication state.
 */
export function learnerContent(course: PublishGateCourse) {
  return {
    slug: course.slug,
    title: course.title,
    description: course.description,
    shortDescription: course.shortDescription,
    thumbnailUrl: course.thumbnailUrl,
    meta: learnerMeta(course.meta),
    level: course.level ?? null,
    category: course.category ?? null,
    iicrcDiscipline: course.iicrcDiscipline ?? null,
    durationHours: course.durationHours ?? null,
    tags: course.tags ?? null,
    modules: [...course.modules]
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .map((m) => ({
        title: m.title,
        lessons: [...m.lessons]
          .sort((a, b) => a.orderIndex - b.orderIndex)
          .map((l) => ({
            id: l.id,
            title: l.title,
            contentType: l.contentType,
            contentBody: l.contentBody,
            isPreview: l.isPreview,
            durationMinutes: l.durationMinutes ?? null,
            resources: l.resources,
          })),
      })),
    quizzes: [...course.quizzes]
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((q) => ({
        id: q.id,
        title: q.title,
        passPercentage: q.passPercentage,
        attemptsAllowed: q.attemptsAllowed,
        questions: [...q.questions]
          .sort((a, b) => a.orderIndex - b.orderIndex)
          .map((x) => ({
            questionText: x.questionText,
            options: x.options,
            correctIndex: x.correctIndex,
            points: x.points,
            explanation: x.explanation,
          })),
      })),
  };
}

/** sha256 of the learner-visible content (see learnerContent). */
export function courseContentSha256(course: PublishGateCourse): string {
  return createHash('sha256').update(JSON.stringify(stable(learnerContent(course)))).digest('hex');
}

export type LearnerText = { id: string; where: string; text: string };

const COURSE_FIELD_LABELS: Record<string, string> = {
  slug: 'course address',
  title: 'course title',
  description: 'course description',
  shortDescription: 'course summary',
  thumbnailUrl: 'course cover',
  meta: 'course page details',
};

/**
 * Push every string leaf of `value`. Nothing is skipped by key or by shape (links, paths and
 * ids included): a skip rule is a way round the scan, and an over-match only blocks.
 */
function walk(value: unknown, id: string, where: string, out: LearnerText[]): void {
  if (typeof value === 'string') {
    if (value.trim()) out.push({ id, where, text: value });
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => walk(v, `${id}[${i}]`, where, out));
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) walk(v, `${id}.${k}`, where, out);
  }
}

/**
 * Every string a learner can see, walked generically from learnerContent and labelled for the
 * admin. The walk covers every key, so a field added to the projection is scanned without a
 * second list to keep in step. A lesson body is one leaf, so it stays whole for the
 * copied-standard-text scan.
 */
export function learnerTexts(course: PublishGateCourse): LearnerText[] {
  const out: LearnerText[] = [];
  for (const [key, value] of Object.entries(learnerContent(course))) {
    if (key === 'modules') {
      (value as ReturnType<typeof learnerContent>['modules']).forEach((m, mi) => {
        for (const [mk, mv] of Object.entries(m)) {
          if (mk !== 'lessons') {
            walk(mv, `modules[${mi}].${mk}`, `module "${m.title}"`, out);
            continue;
          }
          m.lessons.forEach((l, li) => {
            for (const [lk, lv] of Object.entries(l)) {
              const where =
                lk === 'resources'
                  ? `lesson "${l.title}" flashcards, slides or links`
                  : lk === 'title'
                    ? `lesson "${l.title}" title`
                    : `lesson "${l.title}"`;
              walk(lv, `modules[${mi}].lessons[${li}].${lk}`, where, out);
            }
          });
        }
      });
    } else if (key === 'quizzes') {
      (value as ReturnType<typeof learnerContent>['quizzes']).forEach((q, qi) =>
        walk(q, `quizzes[${qi}]`, `quiz "${q.title}"`, out)
      );
    } else {
      walk(value, key, COURSE_FIELD_LABELS[key] ?? `course ${key}`, out);
    }
  }
  return out;
}

/**
 * The forms of a text the GP-748 rule checks: as stored, as read (tags become spaces, entities
 * decoded), and with tags removed outright, so wording split by inline markup
 * (`II<b>CRC</b>`) or written as entities (`&#73;ICRC`) is still seen.
 */
function readableForms(text: string): string[] {
  return [text, htmlToText(text), htmlToText(text.replace(/<[^>]*>/g, ''))];
}

function sample(items: string[]): string {
  const shown = items.slice(0, 3).join('; ');
  return items.length > 3 ? `${shown}; and ${items.length - 3} more` : shown;
}

function evidenceBlockers(slug: string, root: string): PublishBlocker[] {
  const block = (message: string): PublishBlocker[] => [{ check: 'evidence', message }];
  if (!SLUG_RE.test(slug)) {
    return block(`The course address "${slug}" is not a valid slug, so its evidence ledger cannot be found.`);
  }
  const ledgers = LEDGER_LOCATIONS.map((d) =>
    path.join(root, 'data', 'courses', slug, d, 'evidence-ledger.jsonl')
  ).filter((f) => existsSync(f));
  if (ledgers.length === 0) {
    return block(
      `No evidence ledger was found for this course (data/courses/${slug}/.../evidence-ledger.jsonl). Add the course's evidence ledger and close every GAP row, then try again.`
    );
  }
  const out: PublishBlocker[] = [];
  for (const ledger of ledgers) {
    const rel = path.relative(root, ledger).split(path.sep).join('/');
    let result: ReturnType<typeof checkLedger>;
    try {
      result = checkLedger(ledger);
    } catch (e) {
      out.push({
        check: 'evidence',
        message: `The evidence ledger ${rel} could not be checked (${e instanceof Error ? e.message : String(e)}). Fix the ledger, then try again.`,
      });
      continue;
    }
    if (result.gap > 0) {
      out.push({
        check: 'evidence',
        message: `The evidence ledger ${rel} has ${result.gap} open GAP row${result.gap === 1 ? '' : 's'} (${sample(result.gapIds.map(String))}). Resolve each one to VERIFIED, JUSTIFIED or CUT.`,
      });
    }
    // checkLedger is plain JS; its violation lists are { rule, line, message } objects.
    const failures = [...result.schema, ...result.orphan, ...result.founder, ...result.cut] as Array<{
      message: string;
    }>;
    if (failures.length > 0) {
      out.push({
        check: 'evidence',
        message: `The evidence ledger ${rel} fails ${failures.length} rule check${failures.length === 1 ? '' : 's'} (${sample(failures.map((f) => f.message))}). Run npm run check:evidence-ledger and fix them.`,
      });
    }
  }
  return out;
}

function visualsBlockers(course: PublishGateCourse, root: string): PublishBlocker[] {
  const out: PublishBlocker[] = [];
  if (!isCover(root, course.thumbnailUrl)) {
    out.push({ check: 'visuals', message: 'The course has no cover image. Add one.' });
  }
  const noImage: string[] = [];
  const noDiagram: string[] = [];
  let teaching = 0;
  for (const m of course.modules) {
    for (const l of m.lessons) {
      if (l.contentType === 'quiz') continue;
      teaching += 1;
      const urls = lessonUrls(l) as string[];
      if (!urls.some((u) => isLessonImage(root, u))) noImage.push(l.title);
      if (!urls.some((u) => isDiagram(root, u))) noDiagram.push(l.title);
    }
  }
  if (teaching === 0) {
    out.push({ check: 'visuals', message: 'The course has no teaching lessons, so it cannot be checked. Add its lessons.' });
  }
  if (noImage.length > 0) {
    out.push({
      check: 'visuals',
      message: `${noImage.length} lesson${noImage.length === 1 ? ' has' : 's have'} no lesson image (${sample(noImage)}). Add a raster image to each.`,
    });
  }
  if (noDiagram.length > 0) {
    out.push({
      check: 'visuals',
      message: `${noDiagram.length} lesson${noDiagram.length === 1 ? ' has' : 's have'} no course diagram (${sample(noDiagram)}). Add a /courses/<course>/diagrams/*.svg diagram to each.`,
    });
  }
  return out;
}

/**
 * The course as the copied-standard-text scan reads it: a lesson or a quiz is one part, with every
 * string in it. A standard named in the course title counts for the text of a lesson, but each part
 * is judged on its own, because lessons of a finished course may each cite a section or two.
 */
function excerptParts(texts: LearnerText[]): Array<{ title: string; text: string; where: string }> {
  const parts = new Map<string, { titles: string[]; text: string[]; where: string }>();
  for (const t of texts) {
    const key = t.id.match(/^(?:modules\[\d+\](?:\.lessons\[\d+\])?|quizzes\[\d+\])/)?.[0] ?? t.id;
    // The address of a lesson, a quiz or a picture is not its text.
    if (/\.id$/.test(t.id)) continue;
    const part = parts.get(key) ?? { titles: [], text: [], where: t.where };
    (/(?:^|\])\.?title$/.test(t.id) ? part.titles : part.text).push(t.text);
    parts.set(key, part);
  }
  return [...parts.values()].map((p) => ({
    title: p.titles.join('\n'),
    text: p.text.join('\n'),
    where: p.where,
  }));
}

function complianceBlockers(course: PublishGateCourse): PublishBlocker[] {
  const texts = learnerTexts(course);
  const kit: KitCourse = {
    slug: course.slug,
    title: course.title,
    modules: [
      {
        title: 'Learner-visible content',
        lessons: texts.map((t) => ({ id: t.id, title: t.where, contentBody: t.text })),
      },
    ],
  };
  const out: PublishBlocker[] = [];
  const phrases = scanCourseForBannedPhrases(kit);
  if (phrases.length > 0) {
    out.push({
      check: 'compliance',
      message: `The IICRC wording check found ${phrases.length} problem${phrases.length === 1 ? '' : 's'} (${sample(phrases.map((h) => `${h.where ?? 'course'}: ${h.message}`))}). Reword them.`,
    });
  }
  const excerpts = scanRelatedForStandardExcerpts(excerptParts(texts), { addUp: false });
  if (excerpts.length > 0) {
    out.push({
      check: 'compliance',
      message: `${excerpts.length} part${excerpts.length === 1 ? ' looks' : 's look'} like copied standard text (${sample(excerpts.map((h) => String(h.where ?? 'lesson')))}). Rewrite it in CARSI's own words.`,
    });
  }
  // GP-748: the exemption holds only for an approval in force today (status approved, not expired).
  if (!getCurrentCecApproval(course.slug)) {
    const where = [
      ...new Set(
        texts.filter((t) => readableForms(t.text).some((f) => IICRC_OR_CEC_RE.test(f))).map((t) => t.where)
      ),
    ];
    if (course.iicrcDiscipline?.trim()) where.push('its IICRC discipline field');
    if (where.length > 0) {
      out.push({
        check: 'compliance',
        message: `This course is not on the IICRC CEC approvals register, so it may not mention IICRC or CEC, but it does in ${sample(where)}. Remove that wording.`,
      });
    }
  }
  return out;
}

/**
 * GP-827: a course whose completion needs a passed assessment (the GP-432 rule) must give the
 * learner one. The question "does this course need an assessment" is answered by the same
 * function the completion rule uses, so the two cannot disagree. Completion needs a pass on
 * EVERY quiz of the course, so every quiz must have questions and be linked by a lesson; one
 * unreachable or empty quiz strands learners as surely as no quiz at all.
 */
export function assessmentBlockers(course: PublishGateCourse): PublishBlocker[] {
  if (!needsAssessmentForCec(course.slug)) return [];
  const linked = new Set<string>();
  for (const m of course.modules) {
    for (const l of m.lessons) {
      const id = extractQuizIdFromLesson(
        l.contentType,
        l.contentBody,
        Array.isArray(l.resources) ? (l.resources as { url?: string }[]) : []
      );
      if (id != null) linked.add(id);
    }
  }
  const prefix = 'This course is on the IICRC CEC approvals register, so a learner completes it only by passing every quiz on it';
  if (course.quizzes.length === 0) {
    return [{ check: 'assessment', message: `${prefix}, and it has none. Add a quiz with questions and a quiz lesson that links it.` }];
  }
  const broken = course.quizzes.filter((q) => q.questions.length === 0 || !linked.has(q.id)).map((q) => q.title);
  if (broken.length === 0) return [];
  return [
    {
      check: 'assessment',
      message: `${prefix}, and ${broken.length === 1 ? 'this quiz has' : 'these quizzes have'} no questions or no lesson linking ${broken.length === 1 ? 'it' : 'them'} (${sample(broken)}). Give each quiz questions and a quiz lesson, or remove it.`,
    },
  ];
}

function approvalBlockers(course: PublishGateCourse, approval: RecordedApproval | null): PublishBlocker[] {
  if (!approval) {
    return [
      {
        check: 'approval',
        message: 'No approval is recorded. A named reviewer must read the course and select Approve before it can be published.',
      },
    ];
  }
  if (approval.contentSha256 !== courseContentSha256(course)) {
    return [
      {
        check: 'approval',
        message: `The course content changed after ${approval.actorEmail} approved it on ${approval.createdAt.toISOString().slice(0, 10)}. A reviewer must approve the current version.`,
      },
    ];
  }
  return [];
}

/** Every reason the course cannot be published now. Empty means it may be published. */
export function evaluatePublishGate(
  course: PublishGateCourse,
  approval: RecordedApproval | null,
  root: string = process.cwd()
): PublishBlocker[] {
  // Status is the canonical published state (#137); the legacy isPublished flag does not decide.
  const state = (course.status ?? '').toLowerCase();
  const workflow: PublishBlocker[] =
    isPublishedCourseStatus(course.status)
      ? [{ check: 'workflow', message: 'The course is already published.' }]
      : state !== 'in_review'
        ? [{ check: 'workflow', message: 'The course is not in review. Select Submit for review first.' }]
        : [];
  return [
    ...workflow,
    ...evidenceBlockers(course.slug, root),
    ...visualsBlockers(course, root),
    ...complianceBlockers(course),
    ...assessmentBlockers(course),
    ...approvalBlockers(course, approval),
  ];
}
