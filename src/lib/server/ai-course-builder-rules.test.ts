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

/** The system message the model is really sent. */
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
    'asbestos removal work',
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

  it.each([-1, 0.5])('still refuses a reply whose answer mark is %d', async (mark) => {
    chat.mockResolvedValue(reply(mark));
    await expect(generateCourseDraft(input)).rejects.toMatchObject({ status: 502 });
  });

  it('keeps the draft but names a question marked past its last option', async () => {
    chat.mockResolvedValue(reply(5));
    const draft = await generateCourseDraft(input);
    expect(draft.modules[0].lessons.map((l) => l.title)).toEqual(['Start', 'Finish']);
    const faults = draft.review_notes.filter((n) => n.includes('Rewrite it'));
    expect(faults).toHaveLength(1);
    expect(faults[0]).toContain('"Finish": the question "Who confirms it is off?"');
  });

  // Invented filler in the shape of pasted standard text; no real standard is quoted.
  it.each(['ANSI/IICRC S500', 'AS-IICRC Standard S500:2025'])(
    'blocks a reply that looks copied from %s',
    async (name) => {
      const draft = JSON.parse(reply(0)) as {
        modules: Array<{ lessons: Array<{ content: string }> }>;
      };
      draft.modules[0].lessons[0].content = `As set out in ${name}, ${'the example widget shall be placed on the example shelf and '.repeat(5)}then left.`;
      chat.mockResolvedValue(JSON.stringify(draft));
      await expect(generateCourseDraft(input)).rejects.toMatchObject({ status: 422 });
    }
  );
});
