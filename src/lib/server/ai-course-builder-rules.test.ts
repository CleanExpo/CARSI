import { afterEach, describe, expect, it, vi } from 'vitest';

const chat = vi.hoisted(() => vi.fn());
vi.mock('@/lib/openrouter/provider', () => ({
  resolveOpenRouterConfig: () => ({ configured: true, apiKey: 'test', model: 'test' }),
}));
vi.mock('@/lib/openrouter/client', () => ({
  OpenRouterClient: class {
    static extractText = (r: string) => r;
    chat = chat;
  },
}));

import { generateCourseDraft } from './ai-course-builder';

const input = {
  title: 'Drying a wet timber floor',
  course_outline: 'An outline in our own words about drying a wet floor.',
  category: '',
  module_count: 2,
};
const lesson = (title: string, question: string, correct_index: number) => ({
  title,
  content: 'Call the electrician first.',
  quiz_questions: [{ question, options: ['Electrician', 'Painter'], correct_index }],
});
type Draft = { modules: Array<{ name: string; lessons: Array<ReturnType<typeof lesson>> }> };
const reply = (secondAnswer: number) =>
  JSON.stringify({
    modules: [
      {
        name: 'One',
        description: 'First',
        lessons: [
          lesson('Start', 'Who isolates the power?', 0),
          lesson('Finish', 'Who confirms it is off?', secondAnswer),
        ],
      },
    ],
  });

/** The system message the model is really sent, not the constant the module exports. */
async function sentRules(): Promise<string> {
  chat.mockResolvedValue(reply(0));
  await generateCourseDraft(input);
  expect(chat).toHaveBeenCalledTimes(1);
  const { messages } = chat.mock.calls[0][0] as {
    messages: Array<{ role: string; content: string }>;
  };
  return messages
    .filter((m) => m.role === 'system')
    .map((m) => m.content)
    .join('\n');
}

afterEach(() => chat.mockReset());

describe('AI course builder rules', () => {
  it('cites the current edition and never the old one', async () => {
    const rules = await sentRules();
    expect(rules).toContain('AS-IICRC S500:2025');
    expect(rules).not.toContain('S500:2021');
  });

  it.each([
    'New Zealand',
    'never do its work',
    'licensed electrician',
    'isolated the power and confirmed it is off',
    'The standby person does not go in to attempt a rescue',
    'Never send one person in alone',
    'until they are assessed for asbestos',
    'ask only what the lesson teaches',
    'High risk construction work starts only once its written method statement is ready',
    'nobody touches it and a licensed electrician is called',
    'never reset: a licensed electrician finds the cause',
    'Never plan more than 10 A through a 10 A',
    'Volts times amps is VA, not watts',
    'never picked up by hand, with or without gloves',
    '[CHECK SOURCE]',
  ])('sends the model the rule: %s', async (rule) => {
    expect(await sentRules()).toContain(rule);
  });

  it('returns the draft with review notes', async () => {
    chat.mockResolvedValue(reply(0));
    const draft = await generateCourseDraft(input);
    expect(draft.modules).toHaveLength(1);
    expect(draft.review_notes.join('\n')).toContain('New Zealand is not mentioned');
  });

  it('keeps the draft but names a question whose marked answer is not one of its options', async () => {
    chat.mockResolvedValue(reply(5));
    const draft = await generateCourseDraft(input);
    expect(draft.modules[0].lessons.map((l) => l.title)).toEqual(['Start', 'Finish']);
    const faults = draft.review_notes.filter((n) => n.includes('Rewrite it'));
    expect(faults).toHaveLength(1);
    expect(faults[0]).toContain('"Finish": the question "Who confirms it is off?"');
  });

  // Invented filler in the shape of pasted standard text; no real standard is quoted.
  const PASTED = `As set out in ANSI/IICRC S500, ${'the example widget shall be placed on the example shelf and '.repeat(5)}then left.`;

  it.each([
    ['a module name', 'module 1 name', (d: Draft) => (d.modules[0].name = PASTED)],
    ['a lesson title', 'lesson 2', (d: Draft) => (d.modules[0].lessons[1].title = PASTED)],
    [
      'a question',
      'lesson 1',
      (d: Draft) => (d.modules[0].lessons[0].quiz_questions[0].question = PASTED),
    ],
    [
      'an option',
      'lesson 1',
      (d: Draft) => (d.modules[0].lessons[0].quiz_questions[0].options[1] = PASTED),
    ],
  ])('blocks text that looks copied from a standard in %s', async (_, where, plant) => {
    const draft = JSON.parse(reply(0)) as Draft;
    plant(draft);
    chat.mockResolvedValue(JSON.stringify(draft));
    await expect(generateCourseDraft(input)).rejects.toMatchObject({
      status: 422,
      detail: [expect.objectContaining({ where: expect.stringContaining(where) })],
    });
  });

  // The same filler with the standard's name taken out and put somewhere else.
  const UNNAMED = PASTED.replace('ANSI/IICRC S500', 'the document');

  it.each([
    ['the module name', (d: Draft) => (d.modules[0].name = 'Notes on ANSI/IICRC S500')],
    ['another lesson', (d: Draft) => (d.modules[0].lessons[1].content = 'See IICRC S500.')],
  ])('blocks copied text when the standard is named only in %s', async (_, name) => {
    const draft = JSON.parse(reply(0)) as Draft;
    draft.modules[0].lessons[0].content = UNNAMED;
    name(draft);
    chat.mockResolvedValue(JSON.stringify(draft));
    await expect(generateCourseDraft(input)).rejects.toMatchObject({
      status: 422,
      detail: [expect.objectContaining({ where: 'module 1 lesson 1' })],
    });
  });

  it('stops copied text going to the model when only the title names the standard', async () => {
    const split = { ...input, title: 'Notes on ANSI/IICRC S500', course_outline: UNNAMED };
    await expect(generateCourseDraft(split)).rejects.toMatchObject({ status: 422 });
    expect(chat).not.toHaveBeenCalled();
  });

  it('blocks copied text in the reply when only the submitted title names the standard', async () => {
    const draft = JSON.parse(reply(0)) as Draft;
    draft.modules[0].lessons[0].content = UNNAMED;
    chat.mockResolvedValue(JSON.stringify(draft));
    await expect(
      generateCourseDraft({ ...input, title: 'Notes on ANSI/IICRC S500' })
    ).rejects.toMatchObject({
      status: 422,
      detail: [expect.objectContaining({ where: 'module 1 lesson 1' })],
    });
  });

  it('allows a standard that is only named', async () => {
    const draft = JSON.parse(reply(0)) as Draft;
    draft.modules[0].name = 'Aligned to ANSI/IICRC S500';
    chat.mockResolvedValue(JSON.stringify(draft));
    await expect(
      generateCourseDraft({ ...input, title: 'Aligned to ANSI/IICRC S500' })
    ).resolves.toMatchObject({ modules: [expect.anything()] });
  });
});
