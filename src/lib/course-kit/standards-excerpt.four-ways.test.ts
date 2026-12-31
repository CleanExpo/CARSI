/**
 * One set of cases through every way into the copied-standards scanner: the course builder, the
 * course optimiser, the check in front of the AI provider and the publish gate. A case that passes
 * in one and fails in another means a tool has stopped using the shared scanner.
 *
 * Every "copied" phrase here is invented filler. No real standard is quoted.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ chat: vi.fn(), complete: vi.fn(), dto: vi.fn(), save: vi.fn() }));
vi.mock('@/lib/openrouter/provider', () => ({
  resolveOpenRouterConfig: () => ({ configured: true, apiKey: 'test', model: 'test' }),
}));
vi.mock('@/lib/openrouter/client', () => ({
  OpenRouterClient: class {
    static extractText = (r: string) => r;
    chat = mocks.chat;
  },
}));
vi.mock('@/lib/admin/admin-courses-service', () => ({
  adminGetCourse: async () => ({ meta: {}, modules: [] }),
  adminUpdateCourse: vi.fn(),
  courseToAdminDto: mocks.dto,
}));
vi.mock('@/lib/prisma', () => ({ prisma: { $executeRaw: mocks.save } }));
vi.mock('@/lib/server/anthropic-client', () => ({
  resolveAnthropicConfig: () => ({ configured: true }),
  anthropicComplete: mocks.complete,
  AnthropicAPIError: class extends Error {},
}));

import { evaluatePublishGate, type PublishGateCourse } from '@/lib/admin/course-publish-gate';
import { assertEligibleOpenRouterPayload } from '@/lib/ai-governance/provider-payload';
import { AiProcessingBlockedError } from '@/lib/ai-governance/errors';
import { generateCourseDraft } from '@/lib/server/ai-course-builder';
import { generateOptimizedCourseDraft } from '@/lib/server/optimize-course-content';

const FILL = 'Write the reading down beside the time and the place it was taken. '.repeat(5);
const CLEAN_REPLY = Array(3).fill(FILL).join('\n\n');
const NAMED = 'Aligned to AS-IICRC S500:2025';
const NUMBERS = 'See 12.3.1, 12.3.2 and 12.3.3.';

type Field = { title: string; body: string };

const COPIED: Array<[string, Field]> = [
  // Numbers hidden by markup or special spaces.
  [
    'tags in the numbers',
    { title: NAMED, body: `${FILL}Section <b>4.1</b>, Section <i>4.2</i>, Section <b>4.3</b>.` },
  ],
  [
    'tags inside a number',
    { title: NAMED, body: `${FILL}See 12<b>.3.1</b>, 12.<i>3.2</i> and <b>12</b>.3.3.` },
  ],
  [
    'special spaces',
    { title: NAMED, body: `${FILL}Section&nbsp;4.1, Section&#160;4.2, Section&#xa0;4.3.` },
  ],
  [
    'spaces encoded twice',
    {
      title: NAMED,
      body: `${FILL}Section&amp;nbsp;4.1, Section&amp;nbsp;4.2, Section&amp;nbsp;4.3.`,
    },
  ],
  ['two spaces after a comma', { title: NAMED, body: `${FILL}Sections 10.2,  10.3,  and  10.4.` }],
  ['a list over three lines', { title: NAMED, body: `${FILL}Sections\n10.2,\n10.3\nand 10.4.` }],
  [
    'table cells',
    {
      title: NAMED,
      body: `<p>${FILL}</p><table><tr><td>Section</td><td>4.1</td></tr><tr><td>Section</td><td>4.2</td></tr><tr><td>Section</td><td>4.3</td></tr></table>`,
    },
  ],
  [
    'Markdown marks',
    {
      title: NAMED,
      body: `${FILL}**Section** 4.1, Section **4.2**, Section [4.3](https://example.test).`,
    },
  ],
  [
    'between "less than" and "greater than"',
    {
      title: NAMED,
      body: `${FILL}Below &lt; 40. Section 4.1, Section 4.2, Section 4.3. Above &gt; 20.`,
    },
  ],
  [
    'the same signs typed plainly',
    { title: NAMED, body: `${FILL}Below <x Section 4.1, Section 4.2, Section 4.3. Above > 20.` },
  ],
  [
    'invisible characters',
    { title: NAMED, body: `${FILL}See 12.\u200b3.1, 12.3\u00ad.2 and 12.3.\u20603.` },
  ],
  [
    'full-width figures',
    { title: NAMED, body: `${FILL}See １２．３．１, １２．３．２ and １２．３．３.` },
  ],
  [
    'spaces around the dots',
    { title: NAMED, body: `${FILL}See 12 . 3 . 1, 12 .3 .2 and 12 . 3 . 3.` },
  ],
  [
    '"shall" in tags',
    {
      title: NAMED,
      body: `${FILL}It <b>shall</b> be so. It sh<i>all</i> be so. It&nbsp;shall&nbsp;be so.`,
    },
  ],
  // The name written another way, or somewhere else.
  ...(
    [
      'IICRC\nS500',
      'IICRC  S500',
      'IICRC S -500',
      'IICRC S - 500',
      'IICRCS500',
      'IICRC&nbsp;S500',
      'II<b>CRC</b> S5<i>00</i>',
      'AS\u2011IICRC S500',
      'ANSI / IICRC S500',
      'S500',
      'S100',
      'S100 basics',
      'S410: an introduction',
      '_S500_',
    ] as const
  ).map((title): [string, Field] => [`the title "${title}"`, { title, body: `${FILL}${NUMBERS}` }]),
  [
    'the name in the body with a line break',
    { title: 'Drying', body: `${FILL}IICRC\nS500 says so. ${NUMBERS}` },
  ],
  [
    'a heading that is only a code',
    { title: 'Drying', body: `<h2>S100</h2><p>${FILL}${NUMBERS}</p>` },
  ],
  // A common word beside the list excuses nothing.
  [
    'a nearby "guidance"',
    { title: NAMED, body: `${FILL}This guidance is clear about sections 10, 11 and 12.` },
  ],
  [
    'a nearby "guide"',
    { title: NAMED, body: `${FILL}Use it as a guide and follow Sections 10, 11 and 12.` },
  ],
  [
    'the standard called a guide',
    {
      title: NAMED,
      body: `${FILL}Read sections 10, 11 and 12 of the standard and reference guide.`,
    },
  ],
];

/**
 * The original matcher still refuses text that says "IICRC S500" and cites three sections of an Act in
 * the same field, as the live site does today. So the cases about other sources use the short name.
 */
const SHORT = 'Aligned to S500:2025';

const FINE: Array<[string, Field]> = [
  ['a standard that is only named', { title: NAMED, body: `${FILL}Keep a daily record.` }],
  ['an equipment name', { title: 'Using the S500 dehumidifier', body: `${FILL}${NUMBERS}` }],
  [
    'equipment with a longer name',
    { title: 'The S600 LGR Dehumidifier', body: `${FILL}${NUMBERS}` },
  ],
  [
    'a section of an Act that shares a number',
    { title: 'Duties', body: `${FILL}See S 500 of the Example Act 2001. ${NUMBERS}` },
  ],
  [
    'an Act named before its section',
    { title: 'Duties', body: `${FILL}Under the Example Act 2001 (Cth), s500 applies. ${NUMBERS}` },
  ],
  [
    'sections of an Act',
    {
      title: SHORT,
      body: `${FILL}Under the Work Health and Safety Act, section 19 sets the duty, section 27 covers officers and section 28 covers workers.`,
    },
  ],
  [
    'sections of a data sheet',
    { title: SHORT, body: `${FILL}Read sections 2, 4, 8 and 11 of the safety data sheet.` },
  ],
  ['two deep numbers', { title: SHORT, body: `${FILL}See Section 12.3.1 and Section 12.3.2.` }],
  ['measurements', { title: NAMED, body: `${FILL}The rooms are 10.2, 10.3 and 10.4 m long.` }],
  ['no standard named', { title: 'Drying', body: `${FILL}${NUMBERS}` }],
];

const reply = (field: Field) =>
  JSON.stringify({
    modules: [
      {
        name: 'One',
        description: 'First',
        lessons: [
          {
            title: field.title,
            content: field.body,
            quiz_questions: [{ question: 'Who?', options: ['A', 'B'], correct_index: 0 }],
          },
        ],
      },
    ],
  });
const CLEAN: Field = { title: 'Drying', body: FILL };

/** True when the call was refused for copied text, false when it finished. Anything else is a fault. */
async function refused(call: () => Promise<unknown>, statuses: number[]): Promise<boolean> {
  try {
    await call();
    return false;
  } catch (e) {
    const { status } = e as { status?: number };
    if (status !== undefined && statuses.includes(status)) return true;
    throw e;
  }
}

const course = (field: Field) => ({
  title: field.title,
  description: '',
  category: null,
  level: null,
  iicrcDiscipline: null,
  priceAud: 0,
  contentSha256: 'now',
  modules: [{ id: 'm', title: 'Readings', textContent: field.body }],
});

const build = (field: Field) =>
  generateCourseDraft({
    title: field.title,
    course_outline: field.body,
    category: '',
    module_count: 2,
  });

const WAYS: Record<string, (field: Field) => Promise<boolean>> = {
  'builder, before the model': async (field) => {
    mocks.chat.mockResolvedValue(reply(CLEAN));
    const stopped = await refused(() => build(field), [422]);
    expect(mocks.chat).toHaveBeenCalledTimes(stopped ? 0 : 1);
    return stopped;
  },
  'builder, the reply': async (field) => {
    mocks.chat.mockResolvedValue(reply(field));
    return refused(() => build(CLEAN), [422]);
  },
  'optimiser, before the model': async (field) => {
    mocks.dto.mockReturnValue(course(field));
    mocks.complete.mockResolvedValue(CLEAN_REPLY);
    const stopped = await refused(() => generateOptimizedCourseDraft('id'), [400]);
    if (stopped) expect(mocks.complete).not.toHaveBeenCalled();
    expect(mocks.save).toHaveBeenCalledTimes(stopped ? 0 : 1);
    return stopped;
  },
  'optimiser, the reply': async (field) => {
    mocks.dto.mockReturnValue(course({ title: field.title, body: FILL }));
    mocks.complete.mockResolvedValue(CLEAN_REPLY);
    // The first reply lists the titles. The second is the text of module 1.
    mocks.complete
      .mockResolvedValueOnce('1. Readings')
      .mockResolvedValueOnce(`${field.body}\n\n${FILL}\n\n${FILL}`);
    const stopped = await refused(() => generateOptimizedCourseDraft('id'), [502]);
    expect(mocks.save).toHaveBeenCalledTimes(stopped ? 0 : 1);
    return stopped;
  },
  'provider check, one message': async (field) =>
    provider([`Course title: ${field.title}\n\nOutline:\n${field.body}`]),
  'provider check, two messages': async (field) =>
    provider([`Course title: ${field.title}`, field.body]),
  'publish gate': async (field) =>
    gate({ title: field.title, lesson: { title: 'Lesson', contentBody: field.body } }),
  'publish gate, quiz text': async (field) =>
    gate({ title: field.title, lesson: { title: 'Lesson', contentBody: FILL }, quiz: field.body }),
};

function provider(messages: string[]): boolean {
  try {
    assertEligibleOpenRouterPayload(
      [
        { role: 'system', content: 'You help with courses aligned to AS-IICRC S500:2025.' },
        ...messages.map((content) => ({ role: 'user' as const, content })),
      ],
      'course_builder'
    );
    return false;
  } catch (e) {
    if (e instanceof AiProcessingBlockedError) return true;
    throw e;
  }
}

function gate(c: {
  title: string;
  lesson: { title: string; contentBody: string };
  quiz?: string;
}): boolean {
  const stored = {
    slug: 'example-course',
    title: c.title,
    description: null,
    shortDescription: null,
    thumbnailUrl: null,
    status: 'in_review',
    isPublished: false,
    modules: [
      {
        title: 'Module',
        orderIndex: 0,
        lessons: [
          {
            id: 'l',
            contentType: 'text',
            orderIndex: 0,
            isPreview: false,
            resources: null,
            ...c.lesson,
          },
        ],
      },
    ],
    quizzes: c.quiz
      ? [
          {
            id: 'q',
            title: 'Quiz',
            passPercentage: 80,
            attemptsAllowed: 3,
            questions: [
              {
                questionText: 'Which one?',
                options: ['A', 'B'],
                correctIndex: 0,
                orderIndex: 0,
                points: 1,
                explanation: c.quiz,
              },
            ],
          },
        ]
      : [],
  } satisfies PublishGateCourse;
  return evaluatePublishGate(stored, null).some((b) => b.message.includes('copied standard text'));
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.save.mockResolvedValue(1);
});

describe.each(Object.entries(WAYS))('%s', (_way, check) => {
  it.each(COPIED)('refuses copied text: %s', async (_, field) => {
    expect(await check(field)).toBe(true);
  });
  it.each(FINE)('allows %s', async (_, field) => {
    expect(await check(field)).toBe(false);
  });
});
