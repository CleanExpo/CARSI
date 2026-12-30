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

import { generateCourseDraft, SYSTEM_PROMPT } from './ai-course-builder';

const input = {
  title: 'Drying a wet timber floor',
  course_outline: 'An outline in our own words about drying a wet floor.',
  category: '',
  module_count: 2,
};
const reply = (correct_index: number) =>
  JSON.stringify({
    modules: [
      {
        name: 'One',
        description: 'First',
        lessons: [
          {
            title: 'Start',
            content: 'Call the electrician first.',
            quiz_questions: [
              { question: 'Who?', options: ['Electrician', 'Painter'], correct_index },
            ],
          },
        ],
      },
    ],
  });

afterEach(() => chat.mockReset());

describe('AI course builder rules', () => {
  it('cites the current edition and never the old one', () => {
    expect(SYSTEM_PROMPT).toContain('AS-IICRC S500:2025');
    expect(SYSTEM_PROMPT).not.toContain('S500:2021');
  });

  it.each([
    'New Zealand',
    'never do its work',
    'licensed electrician',
    'standby person',
    'asbestos',
  ])('tells the model about: %s', (rule) => expect(SYSTEM_PROMPT).toContain(rule));

  it('returns the draft with review notes', async () => {
    chat.mockResolvedValue(reply(0));
    const draft = await generateCourseDraft(input);
    expect(draft.modules).toHaveLength(1);
    expect(draft.review_notes.join('\n')).toContain('New Zealand is not mentioned');
  });

  it('keeps the draft but names a question whose marked answer is not one of its options', async () => {
    chat.mockResolvedValue(reply(5));
    const draft = await generateCourseDraft(input);
    expect(draft.review_notes.join('\n')).toContain('Rewrite it');
  });
});
