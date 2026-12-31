/**
 * AI-assisted CARSI course creation (GP-129) — server logic.
 *
 * Generates AU-original lesson/quiz drafts from a CARSI-authored outline. The IICRC
 * AI-Use Policy is enforced at BOTH ends (CLAUDE.md § "IICRC standards IP + AI use"):
 *   1. Pre-generation input guard — reject any submission containing IICRC standard text
 *      BEFORE it reaches the model (assertNoStandardText).
 *   2. Post-generation excerpt scan — a release-blocker if the model output itself looks
 *      like a reproduced standard excerpt.
 * Output rules baked into the prompt: Australian-produced (AU English, 230 V/10 A, metric,
 * AUD, AS/NZS + Safe Work Australia), IICRC referenced nominatively only, never reproduced;
 * no IICRC discipline-acronym branding; nothing implying CARSI delivers IICRC certification.
 */

import { z } from 'zod/v3';

import { AiProcessingBlockedError } from '@/lib/ai-governance/errors';
import { AI_BLOCKED_USER_MESSAGE } from '@/lib/ai-governance/messages';
import { OpenRouterClient } from '@/lib/openrouter/client';
import { resolveOpenRouterConfig } from '@/lib/openrouter/provider';
import {
  CourseBuilderInputError,
  assertNoStandardText,
} from '@/lib/course-kit/ai-course-builder-guard';
import { draftReviewNotes } from '@/lib/course-kit/draft-review-notes';
import { scanRelatedForStandardExcerpts } from '@/lib/course-kit/standards-excerpt';

// A full course draft can be large; give the model room beyond the client's
// default 15s timeout so long generations don't abort mid-stream.
const COURSE_BUILDER_TIMEOUT_MS = 60_000;

export class AiCourseBuilderError extends Error {
  readonly status: number;
  readonly detail?: unknown;

  constructor(message: string, status: number, detail?: unknown) {
    super(message);
    this.name = 'AiCourseBuilderError';
    this.status = status;
    this.detail = detail;
  }
}

const InputSchema = z.object({
  title: z.string().trim().min(3, 'Course title is too short').max(160),
  course_outline: z
    .string()
    .trim()
    .min(20, 'Provide a fuller outline (your own words, at least 20 characters)')
    .max(8000),
  category: z.string().trim().max(120).optional().default(''),
  module_count: z.coerce.number().int().min(2).max(5).default(3),
});

export type AiCourseBuilderInput = z.infer<typeof InputSchema>;

export function parseAiCourseBuilderInput(raw: unknown): AiCourseBuilderInput {
  const parsed = InputSchema.safeParse(raw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new AiCourseBuilderError(first?.message ?? 'Invalid input', 400);
  }
  return parsed.data;
}

const QuizQuestionSchema = z.object({
  question: z.string(),
  options: z.array(z.string()).min(2),
  // Any number is kept: a mark that points at no option gets a review note, not an error.
  correct_index: z.number(),
});

const LessonSchema = z.object({
  title: z.string(),
  content: z.string(),
  key_takeaways: z.array(z.string()).default([]),
  quiz_questions: z.array(QuizQuestionSchema).default([]),
});

const ModuleSchema = z.object({
  name: z.string(),
  description: z.string(),
  lessons: z.array(LessonSchema).min(1),
});

const DraftSchema = z.object({ modules: z.array(ModuleSchema).min(1) });

/** The model's draft plus what a reviewer must fix. Notes are hints; none is an approval. */
export type AiCourseDraft = z.infer<typeof DraftSchema> & { review_notes: string[] };

export const SYSTEM_PROMPT = [
  'You are a senior Australian instructional designer authoring original course content for CARSI,',
  'an Australian restoration & cleaning training provider. You write for Australia and New Zealand.',
  '',
  'ABSOLUTE RULES (a violation makes the output unusable):',
  '1. Australian-produced only: Australian English spelling (odour, colour, metre, mould, licence,',
  '   -ise), Australian power (230 V / 50 Hz, 10 A GPO, RCD/safety switch, AS/NZS — never 115 V or US',
  '   circuits), metric units (metres, m², litres, m³/h; imperial only in parentheses), products',
  '   available in Australia in 240 V form, AS/NZS + Safe Work Australia standards, AUD pricing.',
  '2. NEVER reproduce IICRC (or any third-party) standard text — no sections, tables, clause numbers,',
  '   procedures or definitions. You MAY reference a standard nominatively only ("aligned to',
  '   AS-IICRC S500:2025"). Do not paste or paraphrase standard body text.',
  '3. NEVER brand the course with IICRC Registered-Training-School discipline acronyms',
  '   (WRT/ASD/AMRT/FSRT/CCT/TCST) and never call it "[discipline]-aligned".',
  '4. NEVER state or imply that CARSI delivers IICRC certification. CARSI issues its own CARSI',
  '   designations. Do not mention CECs, credits, approval or accreditation anywhere in the content.',
  '5. Write from general domain knowledge and the CARSI-authored outline supplied — not from any',
  '   copyrighted standard. Never invent a source, law, figure or quotation. Where a point needs a',
  '   figure or a legal duty you are not certain of, write [CHECK SOURCE] in its place.',
  '6. New Zealand: where its law, regulator or limits differ, state the New Zealand position beside',
  '   the Australian one (Health and Safety at Work Act 2015, WorkSafe New Zealand).',
  '7. Other trades: restorers suggest the right trade; they never do its work. Never teach a learner',
  '   to do electrical, plumbing, gas, air conditioning, structural, pest or asbestos removal work.',
  '   Say what the technician sees, records and stops, and which licensed trade to call.',
  '   Technicians never dye test for leaks: a plumber or leak detection company finds the leak.',
  '8. Entry safety: nobody steps onto a wet floor near power, or enters a flooded or underfloor area,',
  '   until a licensed electrician has isolated the power and confirmed it is off, solar panels and',
  '   batteries included. For a flooded basement or underfloor area, a competent person first checks',
  '   the structure and decides whether it is a confined space, and a trained standby person stays',
  '   outside. The standby person does not go in to attempt a rescue. Never send one person in alone.',
  '   If it is not a confined space, the competent person still decides what must be in place first.',
  '   Treat flood water from outside as contaminated. Protective gear comes off in a separate dirty',
  '   area. Isolate and unplug a machine before opening it.',
  '   No cutting, drilling, sanding or lifting of old materials until they are assessed for asbestos.',
  '   High risk construction work starts only once its written method statement is ready.',
  '   Air conditioning: if the unit, its controller or any switch, wiring or floor near them is wet, or',
  '   nobody is sure, nobody touches it and a licensed electrician is called. Only if all are dry is it',
  '   switched off at the controller. A safety switch or breaker that trips, even once, is left off and',
  '   never reset: a licensed electrician finds the cause. Never plan more than 10 A through a 10 A',
  '   outlet, plug, lead or power board, whatever the circuit is rated. Volts times amps is VA, not watts.',
  '   A needle or syringe is never picked up by hand, with or without gloves: stop, keep people away, and',
  '   a trained person uses tongs and a sharps container.',
  '   Keep everyone away from damaged chemical containers until a competent person has assessed them.',
  '9. Quizzes: ask only what the lesson teaches. One option is clearly right; the others are mistakes',
  '   a real technician could make, never silly. Keep all options about the same length, so the right',
  '   one is not usually the longest, and vary its position.',
  '',
  'OUTPUT FORMAT: respond with ONLY valid minified JSON, no markdown, no commentary. Shape:',
  '{"modules":[{"name":string,"description":string,"lessons":[{"title":string,"content":string,',
  '"key_takeaways":string[],"quiz_questions":[{"question":string,"options":string[],',
  '"correct_index":number}]}]}]}. Provide 2-4 lessons per module and 2-3 quiz questions per lesson,',
  'each quiz question with 4 options and a 0-based correct_index.',
].join('\n');

function stripJsonFences(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  return (fenced ? fenced[1] : text).trim();
}

/**
 * Guard the input, call the OpenRouter provider of record, validate +
 * excerpt-scan the output.
 * Throws {@link AiCourseBuilderError} with an HTTP status on any failure.
 */
export async function generateCourseDraft(input: AiCourseBuilderInput): Promise<AiCourseDraft> {
  // 1. Pre-generation input guard — reject IICRC standard text before any model call.
  try {
    assertNoStandardText([
      { title: input.title, text: '', where: 'title' },
      { text: input.category, where: 'category' },
      { text: input.course_outline, where: 'course_outline' },
    ]);
  } catch (err) {
    if (err instanceof CourseBuilderInputError) {
      throw new AiCourseBuilderError(err.message, 422, err.hits);
    }
    throw err;
  }

  const cfg = resolveOpenRouterConfig();
  if (!cfg.configured) {
    throw new AiCourseBuilderError('AI course builder is not configured', 503);
  }

  const userPrompt = [
    `Course title: ${input.title}`,
    input.category ? `Category / subject area: ${input.category}` : '',
    `Number of modules: ${input.module_count}`,
    '',
    'CARSI-authored outline / learning objectives (author their own words — not standard text):',
    input.course_outline,
  ]
    .filter(Boolean)
    .join('\n');

  const client = new OpenRouterClient({
    apiKey: cfg.apiKey,
    baseUrl: cfg.baseUrl,
    referer: cfg.referer,
    appTitle: cfg.appTitle,
    timeoutMs: COURSE_BUILDER_TIMEOUT_MS,
  });

  let raw: string;
  try {
    const response = await client.chat({
      aiWorkflow: 'course_builder',
      model: cfg.model,
      max_tokens: 8000,
      temperature: 0.4,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userPrompt },
      ],
    });
    raw = OpenRouterClient.extractText(response);
  } catch (err) {
    if (err instanceof AiProcessingBlockedError) {
      throw new AiCourseBuilderError(err.userMessage || AI_BLOCKED_USER_MESSAGE, 422, {
        code: err.code,
        where: err.where,
      });
    }
    throw new AiCourseBuilderError(
      `Course generation failed: ${err instanceof Error ? err.message : 'unknown error'}`,
      502
    );
  }

  let draft: AiCourseDraft;
  try {
    draft = { ...DraftSchema.parse(JSON.parse(stripJsonFences(raw))), review_notes: [] };
  } catch {
    throw new AiCourseBuilderError('AI returned malformed course content', 502);
  }

  // 2. Post-generation excerpt scan — release-blocker if the output looks like standard text.
  // The submission goes in too, so a standard named only in its title still counts.
  const scanEntries = draft.modules.flatMap((m, mi) => [
    { title: m.name, text: m.description, where: `module ${mi + 1} name and description` },
    // One block per lesson, questions included, so an excerpt spread over the parts still adds up.
    ...m.lessons.map((l, li) => ({
      title: l.title,
      text: [
        l.content,
        ...l.key_takeaways,
        ...l.quiz_questions.flatMap((q) => [q.question, ...q.options]),
      ].join('\n'),
      where: `module ${mi + 1} lesson ${li + 1}`,
    })),
  ]);
  const hits = scanRelatedForStandardExcerpts(scanEntries, {
    context: [{ title: input.title, text: [input.category, input.course_outline].join('\n') }],
  });
  if (hits.length > 0) {
    throw new AiCourseBuilderError(
      'Generated content was flagged as a possible reproduced standard excerpt and was blocked. ' +
        'Reword the outline and try again.',
      422,
      hits
    );
  }

  return { ...draft, review_notes: draftReviewNotes(draft) };
}
