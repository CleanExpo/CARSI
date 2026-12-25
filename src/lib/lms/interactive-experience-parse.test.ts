import { describe, expect, it } from 'vitest';

import { parseInteractiveLessonResource } from '@/lib/lms/interactive-experience-parse';
import { parseLessonResources } from '@/lib/lms/lesson-resources';

describe('parseInteractiveLessonResource', () => {
  it('resolves registry id to full experience', () => {
    const parsed = parseInteractiveLessonResource({
      kind: 'interactive',
      experienceId: 'water-damage-module-3-pilot',
    });
    expect(parsed?.experience.activities.length).toBe(6);
  });

  it('integrates with parseLessonResources', () => {
    const resources = parseLessonResources([
      {
        kind: 'interactive',
        label: 'Pilot',
        experienceId: 'water-damage-module-3-pilot',
      },
    ]);
    expect(resources[0]).toMatchObject({ kind: 'interactive', label: 'Pilot' });
  });

  const inline = (id: string) => ({
    id,
    title: 'Stored copy',
    disclaimer: 'Practice only.',
    activities: [
      {
        id: 'only',
        type: 'decision',
        title: 'Only',
        xp: 5,
        scene: 'A wet hallway',
        prompt: 'Pick one',
        choices: [{ id: 'a', label: 'A', correct: true, feedback: 'Yes' }],
      },
    ],
  });

  it('uses our own definition, not a shorter stored copy under the same id', () => {
    for (const experienceId of ['water-damage-module-3-pilot', 'something-else']) {
      const parsed = parseInteractiveLessonResource({
        kind: 'interactive',
        experienceId,
        experience: inline('water-damage-module-3-pilot'),
      });
      expect(parsed?.experience.activities).toHaveLength(6);
    }
    expect(
      parseInteractiveLessonResource({
        kind: 'interactive',
        experienceId: 'new-one',
        experience: inline('new-one'),
      })?.experience.title
    ).toBe('Stored copy');
  });

  it('keeps a stored scenario that is not ours, with its own optional flag', () => {
    for (const id of ['new-one', 'constructor']) {
      const parse = (optional?: boolean) =>
        parseInteractiveLessonResource({
          kind: 'interactive',
          experienceId: id,
          experience: inline(id),
          optional,
        });
      expect(parse()?.experience.title).toBe('Stored copy');
      expect(parse()?.optional).toBeUndefined();
      expect(parse(true)?.optional).toBe(true);
    }
  });

  it.each([
    ['water-damage-module-3-pilot', true, undefined],
    ['fire-smoke-module-3-pilot', true, undefined],
    ['ppe-eyes', false, true],
    ['ppe-eyes', undefined, true],
  ])('decides whether %s is optional by id, with a stored flag of %s', (id, flag, expected) => {
    const parsed = parseInteractiveLessonResource({
      kind: 'interactive',
      experienceId: id,
      optional: flag,
    });
    expect(parsed?.optional).toBe(expected);
  });
});
