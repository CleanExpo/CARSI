import { getPilotLessonIdForCourse } from '@/lib/lms/append-interactive-pilot';
import { getInteractiveExperienceById } from '@/lib/lms/interactive-experience-registry';
import type { InteractiveLearningOffer } from '@/lib/lms/interactive-learning-catalog';
import { getLiveInteractiveLearningOffers } from '@/lib/lms/interactive-learning-catalog';
import type { InteractiveProgressDocument } from '@/lib/lms/interactive-progress-store';
import { isInteractiveExperienceComplete } from '@/lib/lms/interactive-progress-store';
import { isEnrollmentCompleted } from '@/lib/lms/enrollment-completion';
import type {
  LearnerActivityNudge,
  LearnerLearningJourneyPayload,
  LearnerMilestone,
  LearnerPathwayStep,
  LearnerSkillGapInsight,
} from '@/types/learner-learning-journey';
import type { RenewalCourseSuggestion } from '@/types/renewal';

export type EnrollmentProgressRow = {
  id: string;
  course_slug: string;
  course_title: string;
  iicrc_discipline: string | null;
  completion_percentage: number;
  last_lesson_id: string | null;
  last_lesson_title: string | null;
  last_activity_at: string | null;
  enrollment_status: string;
  completed_at: string | null;
  certificate_issued_at: string | null;
  all_lessons_complete: boolean;
};

export type ResumeLessonRow = {
  course_slug: string;
  course_title: string;
  lesson_id: string;
  lesson_title: string;
  last_activity_at: string | null;
};

const MILESTONE_WINDOW_MS = 120 * 24 * 60 * 60 * 1000;
const RETURNING_GAP_DAYS = 14;

export function daysSinceIso(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  return Math.floor((Date.now() - t) / (24 * 60 * 60 * 1000));
}

export function buildLearnerMilestones(rows: EnrollmentProgressRow[], limit = 2): LearnerMilestone[] {
  const cutoff = Date.now() - MILESTONE_WINDOW_MS;
  const items: LearnerMilestone[] = [];

  for (const row of rows) {
    const certAt = row.certificate_issued_at;
    if (certAt) {
      const t = Date.parse(certAt);
      if (Number.isFinite(t) && t >= cutoff) {
        items.push({
          id: `cert-${row.id}`,
          kind: 'certificate',
          title: 'Certificate on record',
          course_slug: row.course_slug,
          course_title: row.course_title,
          occurred_at: certAt,
          reason: `Your certificate for ${row.course_title} is on your CARSI record — view or download it anytime.`,
          href: '/dashboard/student/credentials',
        });
      }
    }

    const completeAt = row.completed_at;
    if (completeAt && isEnrollmentCompleted(row.enrollment_status)) {
      const t = Date.parse(completeAt);
      if (Number.isFinite(t) && t >= cutoff) {
        items.push({
          id: `complete-${row.id}`,
          kind: 'course_complete',
          title: 'Course completed',
          course_slug: row.course_slug,
          course_title: row.course_title,
          occurred_at: completeAt,
          reason: `You finished ${row.course_title}. Your completion is stored on this enrolment.`,
          href: `/dashboard/learn/${encodeURIComponent(row.course_slug)}`,
        });
      }
    }
  }

  return items
    .sort((a, b) => Date.parse(b.occurred_at) - Date.parse(a.occurred_at))
    .slice(0, limit);
}

export function pickReturningFocus(
  rows: EnrollmentProgressRow[],
  resume: ResumeLessonRow | null
): { course_title: string; days_since: number } | null {
  if (!resume) return null;
  const row = rows.find((r) => r.course_slug === resume.course_slug);
  if (!row || row.all_lessons_complete) return null;
  const days = daysSinceIso(resume.last_activity_at ?? row.last_activity_at);
  if (days === null || days < RETURNING_GAP_DAYS) return null;
  return { course_title: row.course_title, days_since: days };
}

export type QuizGapRow = {
  quiz_id: string;
  quiz_title: string;
  course_slug: string;
  course_title: string;
  score_percent: number;
  passed: boolean;
  lesson_id: string | null;
};

export type NextLessonRow = {
  course_slug: string;
  course_title: string;
  lesson_id: string;
  lesson_title: string;
  content_type: string;
  has_interactive: boolean;
};

/** Discipline follow-ons commonly taken after fundamentals (catalog metadata, not certification claims). */
const PATHWAY_AFTER: Record<string, string[]> = {
  WRT: ['AMRT', 'ASD', 'FSRT'],
  WATER: ['AMRT', 'ASD'],
  AMRT: ['ASD', 'FCT'],
  ASD: ['AMRT'],
  FSRT: ['OCT'],
  OCT: ['ASD'],
};

export function disciplineLabel(raw: string | null | undefined): string | null {
  if (!raw?.trim()) return null;
  const d = raw.trim().toUpperCase();
  if (d === 'WRT' || d === 'WATER') return 'Water damage restoration';
  if (d === 'FSRT' || d === 'FIRE') return 'Fire and smoke restoration';
  if (d === 'AMRT' || d === 'MICROBIAL' || d === 'MOULD') return 'Mould remediation';
  if (d === 'ASD') return 'Applied structural drying';
  if (d === 'OCT') return 'Odour control';
  if (d === 'UFT') return 'Carpet and fabric care';
  return raw.trim();
}

export function buildPathwayNext(args: {
  completedDisciplines: string[];
  enrolledSlugs: Set<string>;
  completedSlugs: Set<string>;
  courseBySlug: Map<string, { title: string; discipline: string | null }>;
}): LearnerPathwayStep | null {
  const completed = new Set(args.completedDisciplines.map((d) => d.toUpperCase()));
  for (const disc of completed) {
    const nextCodes = PATHWAY_AFTER[disc] ?? [];
    for (const code of nextCodes) {
      for (const [slug, meta] of args.courseBySlug) {
        if (args.enrolledSlugs.has(slug) || args.completedSlugs.has(slug)) continue;
        const cd = meta.discipline?.toUpperCase() ?? '';
        if (cd === code) {
          return {
            slug,
            title: meta.title,
            reason: `Builds on your ${disciplineLabel(disc) ?? disc} training — a logical next discipline for restoration practice.`,
            source: 'heuristic',
          };
        }
      }
    }
  }
  return null;
}

export function buildResumeNudge(
  resume: ResumeLessonRow | null,
  args: { focusCourseSlug?: string; returning?: { days_since: number } | null }
): LearnerActivityNudge | null {
  if (!resume) return null;
  if (args.focusCourseSlug && resume.course_slug !== args.focusCourseSlug) return null;
  const days = args.returning?.days_since ?? daysSinceIso(resume.last_activity_at);
  const reason =
    days !== null && days >= RETURNING_GAP_DAYS
      ? `You last opened this lesson about ${days} day${days === 1 ? '' : 's'} ago — resume here to continue ${resume.course_title}.`
      : `Your last opened lesson in ${resume.course_title}. Pick up here to keep progress on record.`;
  return {
    id: `resume-${resume.lesson_id}`,
    kind: 'lesson',
    title: resume.lesson_title,
    reason,
    href: `/dashboard/learn/${encodeURIComponent(resume.course_slug)}?lesson=${encodeURIComponent(resume.lesson_id)}`,
    course_slug: resume.course_slug,
    course_title: resume.course_title,
    discipline_label: null,
  };
}

export function buildActivityNudges(args: {
  enrollments: EnrollmentProgressRow[];
  nextLessons: NextLessonRow[];
  liveOffers: InteractiveLearningOffer[];
  focusCourseSlug?: string;
  resume?: ResumeLessonRow | null;
  returning?: { course_title: string; days_since: number } | null;
  /** Lesson id → server interactive progress for pilot lessons (suppresses completed practice nudges). */
  interactiveProgressByLessonId?: Map<string, InteractiveProgressDocument>;
}): LearnerActivityNudge[] {
  const nudges: LearnerActivityNudge[] = [];
  const enrolledSlugs = new Set(args.enrollments.map((e) => e.course_slug));

  const resumeNudge = buildResumeNudge(args.resume ?? null, {
    focusCourseSlug: args.focusCourseSlug,
    returning: args.returning ?? null,
  });
  if (resumeNudge) nudges.push(resumeNudge);

  for (const offer of args.liveOffers) {
    if (!enrolledSlugs.has(offer.courseSlug)) continue;
    if (args.focusCourseSlug && offer.courseSlug !== args.focusCourseSlug) continue;
    const enr = args.enrollments.find((e) => e.course_slug === offer.courseSlug);
    if (!enr || enr.all_lessons_complete) continue;
    const lessonId = getPilotLessonIdForCourse(offer.courseSlug);
    if (!lessonId) continue;
    const experience = getInteractiveExperienceById(offer.experienceId);
    const lessonProgress = args.interactiveProgressByLessonId?.get(lessonId);
    if (
      experience &&
      lessonProgress &&
      isInteractiveExperienceComplete(experience, lessonProgress[offer.experienceId])
    ) {
      continue;
    }
    nudges.push({
      id: `interactive-${offer.experienceId}`,
      kind: 'interactive',
      title: offer.heroTitle ?? offer.teaser.slice(0, 72),
      reason: `${offer.disciplineLabel} practice — work through scenarios before marking the module complete.`,
      href: `/dashboard/learn/${encodeURIComponent(offer.courseSlug)}?lesson=${encodeURIComponent(lessonId)}`,
      course_slug: offer.courseSlug,
      course_title: offer.courseTitle,
      discipline_label: offer.disciplineLabel,
    });
  }

  for (const row of args.nextLessons) {
    if (args.focusCourseSlug && row.course_slug !== args.focusCourseSlug) continue;
    if (resumeNudge && row.lesson_id === args.resume?.lesson_id) {
      continue;
    }
    if (
      row.has_interactive &&
      isPilotLessonInteractiveComplete(
        row.lesson_id,
        row.course_slug,
        args.interactiveProgressByLessonId
      )
    ) {
      continue;
    }
    const kind =
      row.content_type === 'quiz' ? 'quiz' : row.has_interactive ? 'interactive' : 'lesson';
    const reason =
      kind === 'quiz'
        ? 'Knowledge check — review the module, then attempt the quiz when you are ready.'
        : kind === 'interactive'
          ? 'This lesson includes hands-on restoration practice. Complete the activities, then mark the lesson done.'
          : 'Continue your enrolled course — pick up where you left off.';
    nudges.push({
      id: `next-${row.lesson_id}`,
      kind,
      title: row.lesson_title,
      reason,
      href: `/dashboard/learn/${encodeURIComponent(row.course_slug)}?lesson=${encodeURIComponent(row.lesson_id)}`,
      course_slug: row.course_slug,
      course_title: row.course_title,
      discipline_label: null,
    });
    if (nudges.length >= 4) break;
  }

  return dedupeNudges(nudges).slice(0, 4);
}

function isPilotLessonInteractiveComplete(
  lessonId: string,
  courseSlug: string,
  map?: Map<string, InteractiveProgressDocument>
): boolean {
  if (!map) return false;
  const pilotLessonId = getPilotLessonIdForCourse(courseSlug);
  if (pilotLessonId !== lessonId) return false;
  const offer = getLiveInteractiveLearningOffers().find((o) => o.courseSlug === courseSlug) ?? null;
  if (!offer || offer.status !== 'live') return false;
  const experience = getInteractiveExperienceById(offer.experienceId);
  if (!experience) return false;
  return isInteractiveExperienceComplete(experience, map.get(lessonId)?.[offer.experienceId]);
}

function dedupeNudges(items: LearnerActivityNudge[]): LearnerActivityNudge[] {
  const seen = new Set<string>();
  return items.filter((n) => {
    if (seen.has(n.href)) return false;
    seen.add(n.href);
    return true;
  });
}

export function buildSkillGaps(rows: QuizGapRow[], limit = 3): LearnerSkillGapInsight[] {
  const candidates = rows
    .filter((r) => !r.passed || r.score_percent < 80)
    .sort((a, b) => a.score_percent - b.score_percent);
  return candidates.slice(0, limit).map((r) => ({
    id: `gap-${r.quiz_id}-${r.score_percent}`,
    course_slug: r.course_slug,
    course_title: r.course_title,
    quiz_title: r.quiz_title,
    score_percent: r.score_percent,
    reason:
      r.score_percent < 70
        ? 'Revisit the module and retry the knowledge check — focus on inspection and documentation steps.'
        : 'A refresher on this module will tighten your field judgement before the next assessment.',
    href: r.lesson_id
      ? `/dashboard/learn/${encodeURIComponent(r.course_slug)}?lesson=${encodeURIComponent(r.lesson_id)}`
      : `/dashboard/learn/${encodeURIComponent(r.course_slug)}`,
  }));
}

export function journeyHeadline(args: {
  skillGaps: LearnerSkillGapInsight[];
  activityNudges: LearnerActivityNudge[];
  pathway: LearnerPathwayStep | null;
  returning?: { course_title: string; days_since: number } | null;
}): string | null {
  if (args.returning && args.returning.days_since >= RETURNING_GAP_DAYS) {
    return `Welcome back — resume ${args.returning.course_title} when you are ready. Your progress is saved.`;
  }
  if (args.skillGaps.length > 0) {
    return `Strengthen ${args.skillGaps[0].course_title} before moving on — we have practice and quiz targets ready.`;
  }
  if (args.activityNudges.some((n) => n.kind === 'interactive')) {
    return 'Hands-on practice is available in your current courses — scenarios reflect real Australian job-site decisions.';
  }
  if (args.pathway) {
    return `Next in your restoration pathway: ${args.pathway.title}.`;
  }
  if (args.activityNudges.length > 0) {
    return 'Pick up your next lesson or knowledge check to keep momentum.';
  }
  return null;
}

export function assembleLearnerJourney(args: {
  courseRecommendations: RenewalCourseSuggestion[];
  activityNudges: LearnerActivityNudge[];
  skillGaps: LearnerSkillGapInsight[];
  pathwayNext: LearnerPathwayStep | null;
  milestones: LearnerMilestone[];
  returning?: { course_title: string; days_since: number } | null;
}): LearnerLearningJourneyPayload {
  const headline = journeyHeadline({
    skillGaps: args.skillGaps,
    activityNudges: args.activityNudges,
    pathway: args.pathwayNext,
    returning: args.returning,
  });
  return {
    course_recommendations: args.courseRecommendations,
    activity_nudges: args.activityNudges,
    skill_gaps: args.skillGaps,
    pathway_next: args.pathwayNext,
    milestones: args.milestones,
    headline,
  };
}
