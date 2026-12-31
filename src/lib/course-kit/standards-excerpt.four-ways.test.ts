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

/**
 * The original matcher still refuses text that says "IICRC S500" and cites three sections of an Act in
 * the same field, as the live site does today. So the cases about other sources use the short name.
 */
const SHORT = 'Aligned to S500:2025';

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
  [
    'section signs from a web page',
    { title: NAMED, body: `${FILL}&sect;4.1 Do this. &sect;4.2 Do that. &sect;4.3 Stop.` },
  ],
  [
    'wide and thin spaces',
    { title: NAMED, body: `${FILL}Section&ensp;4.1, Section&emsp;4.2, Section&thinsp;4.3.` },
  ],
  [
    'a space with no semicolon',
    { title: NAMED, body: `${FILL}Section&nbsp4.1, Section&nbsp4.2, Section&nbsp4.3.` },
  ],
  [
    'soft hyphens',
    { title: NAMED, body: `${FILL}It sh&shy;all be so. It sh&shy;all be so. It sh&shy;all be so.` },
  ],
  [
    'numbers broken by a PDF',
    { title: NAMED, body: `${FILL}See 12.3.\n1 and 12.3.\n2 and 12.3.\n3.` },
  ],
  [
    'words broken by a PDF',
    { title: NAMED, body: `${FILL}Sec-\ntion 4.1, Sec-\ntion 4.2, Sec-\ntion 4.3.` },
  ],
  ['spaces after the dots', { title: NAMED, body: `${FILL}See 12. 3. 1, 12. 3. 2 and 12. 3. 3.` }],
  ['"Sec" and "para"', { title: NAMED, body: `${FILL}See Sec 4.1, para 4.2 and subsection 4.3.` }],
  ['a colon after "Sections"', { title: NAMED, body: `${FILL}Sections: 4.1, 4.2, 4.3.` }],
  [
    'numbers in brackets',
    { title: NAMED, body: `${FILL}Section (4.1), Section No. 4.2 and clause (4.3).` },
  ],
  ['a range', { title: NAMED, body: `${FILL}Sections 4.1 through 4.4 apply.` }],
  ['letters after the numbers', { title: NAMED, body: `${FILL}See 12.3.1a, 12.3.2b and 12.3.3c.` }],
  [
    'a column of numbers',
    {
      title: NAMED,
      body: `<p>${FILL}</p><table><tr><th>Section</th><th>Topic</th></tr><tr><td>4.1</td><td>One</td></tr><tr><td>4.2</td><td>Two</td></tr><tr><td>4.3</td><td>Three</td></tr></table>`,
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
      'Drying to S500 in line with the WHS Act',
      'WHS Regulations and S500',
      'Under the WHS Act, S500 is the benchmark',
      'Complies with S500 under the Work Health and Safety Act',
      'S500 moisture meters and dry standards',
      'S500 dehumidifiers and drying',
      'S500 dehumidifier sizing',
      'S500 moisture meter readings explained',
      'The S500 series, part 1',
      'S500 room by room',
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
    'clause-style numbers of "this guide"',
    { title: SHORT, body: `${FILL}Read sections 4.1, 4.2 and 4.3 of this guide.` },
  ],
  [
    'a contract mentioned after the list',
    {
      title: SHORT,
      body: `${FILL}Read Sections 10.2, 10.3 and 10.4 in full before signing the contract.`,
    },
  ],
  [
    'a contract mentioned after each citation',
    {
      title: SHORT,
      body: `${FILL}Do Section 10.2 in line with the contract. Do Section 10.3 in line with the contract. Do Section 10.4 in line with the contract.`,
    },
  ],
  [
    'a report mentioned after plain numbers',
    {
      title: SHORT,
      body: `${FILL}Follow Sections 10, 11 and 12 in completing the inspection report.`,
    },
  ],
  [
    'a contract mentioned before the list',
    {
      title: SHORT,
      body: `${FILL}After signing the contract, Sections 10.2, 10.3 and 10.4 apply.`,
    },
  ],
  [
    'a Markdown table',
    {
      title: SHORT,
      body: `${FILL}\n\n| Section | Rule |\n| --- | --- |\n| 4.1 | One |\n| 4.2 | Two |\n| 4.3 | Three |\n`,
    },
  ],
  [
    'columns with tabs',
    { title: SHORT, body: `${FILL}\nClause / Section\tRule\n4.1\tOne\n4.2\tTwo\n4.3\tThree\n` },
  ],
  [
    '"this version" before the numbers',
    { title: SHORT, body: `${FILL}In this version 12.3.1, 12.3.2 and 12.3.3 are new.` },
  ],
  [
    'several numbers in one table cell',
    {
      title: SHORT,
      body: `<p>${FILL}</p><table><tr><th>Section</th><th>Rule</th></tr><tr><td>4.1<br>4.2<br>4.3</td><td>Do</td></tr></table>`,
    },
  ],
  [
    'a list in one table cell',
    {
      title: SHORT,
      body: `<p>${FILL}</p><table><tr><th>Section</th><th>Rule</th></tr><tr><td><ul><li>4.1</li><li>4.2</li><li>4.3</li></ul></td><td>Do</td></tr></table>`,
    },
  ],
  [
    'cells with no closing tag',
    {
      title: SHORT,
      body: `<p>${FILL}</p><table><tr><th>Section<th>Rule<tr><td>4.1<td>Do<tr><td>4.2<td>Do<tr><td>4.3<td>Do</table>`,
    },
  ],
  [
    'a code heading inside a layout table',
    {
      title: 'Carpet',
      body: `<table><tr><td><h2>S100</h2><p>${FILL} See 12.3.1, 12.3.2 and 12.3.3.</p></td></tr></table>`,
    },
  ],
  [
    'broken numbers that run on',
    { title: SHORT, body: `${FILL}As 12.3.\n1 says, and 12.3.\n2 says, and 12.3.\n3 says.` },
  ],
  [
    'a law mentioned before the list',
    {
      title: SHORT,
      body: `${FILL}To meet the WHS Act, Sections 10.2, 10.3 and 10.4 apply to all work.`,
    },
  ],
  [
    'any contract after the list',
    { title: SHORT, body: `${FILL}Use Sections 10.2, 10.3 and 10.4 in every contract.` },
  ],
  [
    'a law supported by the list',
    {
      title: SHORT,
      body: `${FILL}This supports the WHS Regulations: Section 10.2, Section 10.3 and Section 10.4 set out the steps.`,
    },
  ],
  [
    'tab columns with wrapped rows',
    {
      title: SHORT,
      body: `${FILL}\nSection\tRule\n4.1\tDo it\nand again.\n4.2\tDo it\nand again.\n4.3\tDo it\nand again.\n`,
    },
  ],
  [
    'a table whose first cell spans the rows',
    {
      title: SHORT,
      body: `<p>${FILL}</p><table><tr><th>Topic</th><th>Section</th></tr><tr><td rowspan="3">Drying</td><td>4.1</td></tr><tr><td>4.2</td></tr><tr><td>4.3</td></tr></table>`,
    },
  ],
  [
    'a table whose heading spans columns',
    {
      title: SHORT,
      body: `<p>${FILL}</p><table><tr><th colspan="2">Topic</th><th>Section</th></tr><tr><td>A</td><td>B</td><td>4.1</td></tr><tr><td>A</td><td>B</td><td>4.2</td></tr><tr><td>A</td><td>B</td><td>4.3</td></tr></table>`,
    },
  ],
  [
    'the standard called a guide',
    {
      title: NAMED,
      body: `${FILL}Read sections 10, 11 and 12 of the standard and reference guide.`,
    },
  ],
];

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
  ['dates', { title: SHORT, body: `${FILL}Read on 12.11.26, 13.11.26 and 14.11.26.` }],
  [
    'software versions',
    { title: SHORT, body: `${FILL}The logger runs version 1.2.3, 1.2.4 or 1.3.0.` },
  ],
  [
    'a New Zealand Act',
    {
      title: SHORT,
      body: `${FILL}Health and Safety at Work Act 2015 (NZ): section 36 (business), section 44 (officers) and section 45 (workers).`,
    },
  ],
  [
    'a code of practice',
    { title: SHORT, body: `${FILL}See sections 4.1, 4.2 and 4.3 of the model Code of Practice.` },
  ],
  [
    'a named public guide',
    { title: SHORT, body: `${FILL}See sections 4.1, 4.2 and 4.3 of the WorkSafe Victoria guide.` },
  ],
  [
    'a wiring rule',
    {
      title: SHORT,
      body: `${FILL}See clause 2.1 of AS/NZS 3760, clause 2.2 of AS/NZS 3012 and clause 2.3 of AS/NZS 3745.`,
    },
  ],
  ['a job form', { title: SHORT, body: `${FILL}Fill in sections 1, 2 and 3 of the job form.` }],
  [
    'a model number in an equipment table',
    {
      title: 'Equipment log',
      body: `<p>${FILL}</p><table><tr><th>Model</th><th>Serviced</th></tr><tr><td>S600</td><td>12.11.24, 12.11.25 and 12.11.26</td></tr></table>`,
    },
  ],
  [
    'the requirements of a law named first',
    {
      title: SHORT,
      body: `${FILL}Check the requirements of the WHS Regulations, clauses 3.1, 3.2 and 3.3.`,
    },
  ],
  [
    'dotted sections of a law named first',
    {
      title: SHORT,
      body: `${FILL}Your duties under the WHS Regulations 2011, Sections 10.2, 10.3 and 10.4.`,
    },
  ],
  [
    'a table of readings',
    {
      title: SHORT,
      body: `<p>${FILL}</p><table><tr><th>Section</th><th>MC %</th></tr><tr><td>A</td><td>12.5</td></tr><tr><td>B</td><td>13.1</td></tr><tr><td>C</td><td>11.8</td></tr></table>`,
    },
  ],
  [
    'numbered steps that end in a reading',
    {
      title: SHORT,
      body: `${FILL}\n1. Dry the slab to 12.5.\n2. Dry the frame to 13.5.\n3. Dry the floor to 11.5.\n4. Record it.`,
    },
  ],
  [
    'readings at the end of a sentence',
    {
      title: SHORT,
      body: `${FILL}It read 12.5. 3 rooms were wet. It read 13.5. 2 rooms were wet. It read 11.5. 4 rooms were wet.`,
    },
  ],
  [
    'parts of the course',
    { title: SHORT, body: `${FILL}See Part 1.1, Part 1.2 and Part 1.3 of this course.` },
  ],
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

type OneLesson = { title: string; contentBody: string };

function gate(c: { title: string; lesson: OneLesson | OneLesson[]; quiz?: string }): boolean {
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
        lessons: [c.lesson].flat().map((lesson, i) => ({
          id: `l${i}`,
          contentType: 'text',
          orderIndex: i,
          isPreview: false,
          resources: null,
          ...lesson,
        })),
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

describe('one course or one chat is not one paste', () => {
  const lesson = (title: string, contentBody: string) => ({ title, contentBody });
  it('the publish gate judges each lesson on its own', () => {
    const cite = (n: number) => lesson(`Lesson ${n}`, `${FILL}See Section 4.${n}.`);
    expect(gate({ title: SHORT, lesson: [cite(1), cite(2), cite(3)] })).toBe(false);
    expect(gate({ title: SHORT, lesson: [cite(1), lesson('Two', `${FILL}${NUMBERS}`)] })).toBe(
      true
    );
  });

  const messages =
    (...turns: Array<['system' | 'user' | 'assistant', string]>) =>
    () =>
      assertEligibleOpenRouterPayload(
        turns.map(([role, content]) => ({ role, content })),
        'margot_public_chat'
      );
  const ACT = `${FILL}The WHS Act 2011 sets duties. Section 19 covers the business. Section 27 covers officers. Section 28 covers workers.`;

  it.each([
    [
      'a law answer after a reply that names the standard',
      [
        ['assistant', 'S500:2025 covers it.'],
        ['assistant', ACT],
        ['user', 'Thanks'],
      ],
    ],
    [
      'a law answer that names the standard itself',
      [
        ['assistant', `S500:2025 is a standard. ${ACT}`],
        ['user', 'Thanks'],
      ],
    ],
    [
      'a person quoting numbers after such a reply',
      [
        ['assistant', 'S500:2025 covers it.'],
        ['user', `${FILL}${NUMBERS}`],
      ],
    ],
    [
      'two messages with two signs each',
      [
        ['user', `${FILL}S500:2025. See 12.3.1 and 12.3.2.`],
        ['assistant', 'Yes.'],
      ],
    ],
  ] as Array<[string, Array<['user' | 'assistant', string]>]>)('Margot answers %s', (_, turns) => {
    expect(messages(['system', 'We cite AS-IICRC S500:2025.'], ...turns)).not.toThrow();
  });

  it('separate messages to a course tool are not added together', () => {
    const cite = (n: number) => `${FILL}See Section 4.${n}.`;
    expect(provider([SHORT, cite(1), cite(2), cite(3)])).toBe(false);
  });

  it('a long paste from the standards store is refused in a reply, tags or not', () => {
    const paste = `${FILL}${FILL}From the IICRC S500 standards subscription. Section <b>4.1</b>, Section <b>4.2</b>, Section <b>4.3</b>.`;
    expect(messages(['assistant', paste], ['user', 'Hello'])).toThrow(AiProcessingBlockedError);
  });

  it('a reply the live site refuses today is still refused', () => {
    const copied = `${FILL}IICRC S500. ${NUMBERS}`;
    expect(messages(['assistant', copied], ['user', 'Hello'])).toThrow(AiProcessingBlockedError);
  });

  it('our own instructions are read too', () => {
    const copied = `${FILL}S500:2025. ${NUMBERS}`;
    expect(messages(['system', copied], ['user', 'Hello'])).toThrow(AiProcessingBlockedError);
  });
});
