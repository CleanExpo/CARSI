import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * Safety rules that several courses repeat. Each is written once, in
 * .claude/skills/carsi-course-production/SKILL.md ("Safety rules, written once"). This test finds
 * a copy that has drifted, in a lesson, quiz, card, diagram or staged draft. It looks for wordings
 * that were wrong before; it does not prove that a new wording is right.
 */
const COURSES = [
  'asbestos-awareness-for-restoration-technicians',
  'assessing-indoor-environment-conditions',
  'category-3-sewage-black-water-remediation',
  'commercial-floor-care-schools-childcare',
  'fire-smoke-damage-restoration-fundamentals',
  'introduction-to-biological-contaminants-and-treatments',
  'introduction-to-developing-a-drying-protocol',
  'introduction-to-drying-difficult-materials',
  'introduction-to-exterior-envelope-drying-strategies',
  'introduction-to-hvac-systems-and-drying-strategies',
  'introduction-to-large-loss-drying-projects',
  'introduction-to-upholstery-cleaning-and-drying',
  'level-3-mould-remediation-c5797369',
  'mould-remediation-fundamentals',
  'ozone-and-hydroxyl-generators-what-the-evidence-says',
  'structural-drying-fundamentals',
  'timber-floor-assessment-restoration',
  'trauma-crime-scene-decontamination-fundamentals',
  'whs-fundamentals-for-restoration-and-cleaning-professionals',
];

type Unit = { where: string; text: string };

const plain = (s: string) =>
  s
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|\u00a0/g, ' ')
    .replace(/&times;/g, '×')
    .replace(/&asymp;/g, '≈')
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ');

function files(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]
  );
}

function lessons(file: string, label: string): Unit[] {
  if (!existsSync(file)) return [];
  const { courses } = JSON.parse(readFileSync(file, 'utf8')) as {
    courses: {
      slug: string;
      title?: string | null;
      description?: string | null;
      shortDescription?: string | null;
      modules?: { lessons: { title: string; contentBody?: string | null }[] }[];
    }[];
  };
  const chosen = courses.filter((c) => COURSES.includes(c.slug));
  const blurbs = chosen.map((c) => ({
    where: `${label} ${c.slug}: description`,
    text: plain([c.title, c.shortDescription, c.description].filter(Boolean).join(' ')),
  }));
  const bodies = chosen
    .flatMap((c) => (c.modules ?? []).flatMap((m) => m.lessons.map((l) => ({ c, l }))))
    .map(({ c, l }) => ({
      where: `${label} ${c.slug}: ${l.title}`,
      text: plain(l.contentBody ?? ''),
    }));
  return [...blurbs, ...bodies];
}

/**
 * A quiz, flashcard set, assessment or script, one unit for each piece of text. A learner reads one
 * question or one explanation at a time, so a condition in another question must not count. An
 * evidence ledger is read one entry at a time.
 */
function pieces(file: string): Unit[] {
  const raw = readFileSync(file, 'utf8');
  if (!/\.jsonl?$/.test(file)) return [{ where: file, text: plain(raw) }];
  const out: Unit[] = [];
  const walk = (value: unknown, path: string): void => {
    if (typeof value === 'string') out.push({ where: `${file} ${path}`, text: plain(value) });
    else if (value && typeof value === 'object') {
      for (const [key, child] of Object.entries(value)) walk(child, path ? `${path}.${key}` : key);
    }
  };
  if (file.endsWith('.jsonl')) {
    raw.split('\n').forEach((line, i) => {
      if (line.trim()) out.push({ where: `${file} line ${i + 1}`, text: plain(line) });
    });
  } else walk(JSON.parse(raw), '');
  return out;
}

/** Course files in data/seed name their course inside, and some file names do not match it. */
const seedFiles = files('data/seed')
  .filter((f) => f.endsWith('.json') && !f.endsWith('courses-catalog.json'))
  .map((f) => {
    const data = JSON.parse(readFileSync(f, 'utf8')) as { courseSlug?: string; slug?: string };
    return { f, slug: data?.courseSlug ?? data?.slug };
  });
const seedFilesFor = (slug: string) => seedFiles.filter((s) => s.slug === slug).map((s) => s.f);

const SCRIPT_FILE =
  /((watch-listen|voice|voiceover|video|narration|scripts?)[/-][^/]*\.(json|srt|txt|md|ts)|[.-]script\.json|voiced[^/]*\.json|\.vtt)$/i;

const units: Unit[] = [
  ...lessons('data/seed/courses-catalog.json', 'catalogue'),
  ...files('docs/sign-off')
    .filter((f) => f.endsWith('.md'))
    .map((f) => ({ where: f, text: plain(readFileSync(f, 'utf8')) })),
  // Voice, video and Watch & Listen scripts are read for every course, not only those listed.
  ...['data/courses', 'public/courses', 'src/lib/lms/watch-listen', 'data/seed', 'data/video']
    .flatMap(files)
    .filter((f) => SCRIPT_FILE.test(f))
    .flatMap(pieces),
  ...COURSES.flatMap((slug) => [
    ...lessons(`data/courses/${slug}/v1-draft/courses-catalog.json`, 'staged'),
    ...[
      ...seedFilesFor(slug),
      ...files(`public/courses/${slug}`).filter((f) => /\.(md|svg)$/.test(f)),
      ...files(`data/courses/${slug}`).filter((f) =>
        /(quiz\w*\.json|ledger\.jsonl|assessment\.json|case-assessments\/.*\.md)$/.test(f)
      ),
    ].flatMap(pieces),
  ]),
];

/**
 * `learnersOnly` leaves out the evidence ledgers, which quote what a regulator says and are never shown
 * to a learner. `ofFile` keeps a rule to diagrams and cards, which are read alone. `needs`, when given, must appear in every unit that `finds` matches. Without it, any match fails. */
const RULES: {
  rule: string;
  finds: RegExp;
  needs?: RegExp;
  learnersOnly?: boolean;
  ofFile?: RegExp;
}[] = [
  {
    rule: 'a shock never sends the reader to the switchboard without every condition',
    // Each condition can come anywhere in the same piece of text, in any order.
    finds:
      /\b(switch|turn|shut|isolate|cut|kill|flick)(ed|es|s|ing|ting|ching|d)?\b(?! [^.]{0,40}\b(outlet|breaker at)\b)[^.:;,]{0,40}\b(at|on) the (main |meter )?(switch ?)?(board|mains|box)\b(?! is not proof)|power off at the (switch ?)?board before|use the switches on the front of (the|a) (switch)?board|\b(pull|drag|move) (him|her|them|the person|the victim)\b[^.]{0,30}\b(lead|cable|wire|power)/i,
    needs:
      /^(?=.*trained and authorised you)(?=.*person in charge)(?=.*dry and undamaged)(?=.*safety panel in place)(?=.*hands and footwear are dry)(?=.*without going through a wet area)(?=.*medical equipment)(?=.*hear thunder or see lightning)|off at the mains.{0,400}(do not touch|no technician touches) the switchboard/i,
    learnersOnly: true,
  },
  {
    rule: 'nobody opens or uses a switchboard while a storm is close',
    finds: /open the hinged door|(use|switches on) the front of (the|a) (switch)?board/i,
    needs: /hear thunder or see lightning, or a storm is close, stay away from the switchboard/i,
    learnersOnly: true,
  },
  // Order: a stop that comes after the step it should prevent does not protect anyone.
  {
    rule: 'water that got in earlier is ruled out before the switchboard is opened, not after',
    finds: /(open the hinged door|front of (the|a) (switch)?board).*may have (got|been|reached)/i,
  },
  {
    rule: 'a board that water ever reached waits for a licensed electrician, even if it looks dry',
    finds: /open the hinged door|(use|switches on) the front of (the|a) (switch)?board/i,
    needs:
      /or may have at any time, stay away from it even if it looks dry now.*o to the switchboard only if no storm is close.*(open the hinged door|the front of)/i,
    learnersOnly: true,
  },
  {
    rule: 'work starts when the material is clear of asbestos, not when a result arrives',
    finds:
      /asbestos( and lead)? (test )?results? (is |are )?(in hand|back|in)\b[^.]{0,80}\b(cut|sand|remov|lift|drill|open|strip)/i,
    learnersOnly: true,
  },
  {
    rule: 'a passage that removes a lining or a floor covering also names asbestos',
    finds:
      /\b(remove|cut out|strip)\b[^.]{0,30}\b(plasterboard|linings?|sheet|carpet|vinyl|underlay)\b/i,
    needs: /asbestos/i,
    ofFile: /(diagrams\/.*\.svg|field-tools\/.*\.md)$/,
  },
  {
    rule: 'a tripped RCD or breaker is left off from the first trip',
    finds:
      /keep resetting|will not reset|trips again|if it trips,? ?:? unplug|resets a tripped board in a wet/i,
  },
  {
    rule: 'volts times amps is VA, never watts',
    finds:
      /(230 V? ?[×x] ?[\d.]+( A)?|[\d.]+ ?[×x] ?230( V)?) ?[=≈] ?[\d,.]+ k?W\b|\d A ?[=≈(]+ ?(about )?[\d,]+ W\b|\d A,? at 230 V,? \(?about [\d,]+ W\b|\d A, about [\d,]+ W\b/,
  },
  {
    rule: 'an air conditioner is touched only when everything near it is known to be dry',
    finds: /(switch|turn)(ed)?\b[^.]{0,60}\boff at (the|its) controller|: off at the controller/i,
    needs: /not sure|uncertain|are all dry|all dry|confirmed dry/i,
  },
  {
    rule: 'asbestos is assessed before anything is disturbed, not only before a cut',
    // "Before" and only a cut, with asbestos in the same sentence or the one beside it.
    finds:
      /asbestos[^.]{0,60}\b(before|until)\b (it is |anything is |any |a |the first |anyone |you )?(new |ceiling |wall )*(cut|cuts|cutting|cut-out)\b(?!,? (or |and )?(lift|drill|strip|roll|sand)| into)|(before|until) (you cut|any cut-out|any cutting|anyone cuts|cutting( a| any)?( wall)? linings?)\b(?!,? (or |and )?(lift|drill|repair|roll|sand))[^.]{0,60}asbestos|stops cutting until sampled|before cutting any lining|\b(nothing|no \w+) is cut (until|before)|before you (drill or cut|cut or drill) any lining\b|before any( \w+)? lining is cut\b(?!,)|before cutting starts|test(ed)? before cutting|can they start cutting/i,
  },
  {
    rule: 'a standby person is outside whether or not it is a confined space',
    finds: /(if|where) it is (a confined space|one)\b[^.[]*\ba trained standby/i,
  },
  {
    rule: 'a supervisor saying it is safe is never the only check before entry',
    finds: /(open|enter)[^.]{0,40} until your supervisor confirms it is safe/i,
  },
  {
    rule: 'gloves alone are never the control for a needle',
    finds: /needles?\b[^.]{0,60}\btongs or [\w -]*gloves|tongs or resistant gloves/i,
  },
  {
    rule: 'New Zealand is told of a possible 5 m fall at least 24 hours ahead',
    finds: /(fall(ing)?|risk)[^.]{0,30} 5 (m|metres) or more/i,
    needs: /24 hours/i,
  },
  {
    rule: 'a bigger circuit never raises the limit of a 10 A outlet',
    finds: /10 A on any outlet or circuit unless/i,
  },
];

/**
 * Exact words that a rule finds but that are right where they stand. Each entry excuses one phrase
 * in one place from one rule: change the words, or break another rule there, and the test fails.
 */
const ALLOWED: { where: string; found: string }[] = [
  // Recorded audio: "check for asbestos before you cut or pull out anything old".
  {
    where:
      'data/courses/introduction-to-water-damage-restoration/watch-listen/script.json 7.listen.4',
    found: 'asbestos before you cut or pull out anything old',
  },
  {
    where: 'src/lib/lms/watch-listen/water-lessons.json 6.media.audio.transcript.4.text',
    found: 'asbestos before you cut or pull out anything old',
  },
  // The wrong answer of an exercise, with its correction beside it.
  {
    where: 'src/lib/lms/watch-listen/water-experiences.ts',
    found: "label: 'Walk in quickly and turn the power off at the board',",
  },
];

const withoutAllowed = (u: Unit): string =>
  ALLOWED.filter((a) => a.where === u.where).reduce((t, a) => t.replace(a.found, ' '), u.text);

describe('safety rules repeated across courses', () => {
  it('reads every course', () => {
    for (const slug of COURSES) expect(units.some((u) => u.where.includes(slug))).toBe(true);
    expect(units.length).toBeGreaterThan(400);
    // A file that names one of these courses, under any folder or file name, must be read.
    const read = new Set(units.map((u) => u.where.replace(/(\.jsonl?) .*$/, '$1')));
    const missed = seedFiles.filter((s) => COURSES.includes(s.slug ?? '') && !read.has(s.f));
    expect(missed).toEqual([]);
    for (const f of [
      'data/seed/commercial-floor-care-quiz.json',
      'data/seed/assessment-drafts/whs-fundamentals-for-restoration-and-cleaning-professionals.quizzes.json',
      'data/seed/flashcards/commercial-floor-care-schools-childcare.json',
      'data/seed/mould-remediation-fundamentals-assessment.json',
    ]) {
      expect(read.has(f), f).toBe(true);
    }
  });

  it('reads each question, explanation and script on its own', () => {
    const at = (path: string) => units.find((u) => u.where.endsWith(path));
    const quiz = 'data/seed/level-3-mould-remediation-c5797369-quiz.json quizzes.6.questions.21';
    expect(at(`${quiz}.explanation`)?.text).toContain('trained and authorised you');
    expect(at(`${quiz}.questionText`)?.text).not.toContain('trained and authorised you');
    expect(at('watch-listen/water-experiences.ts')).toBeDefined();
    for (const kind of [
      'watch-listen/script.json ',
      '.vtt',
      '.script.json ',
      'voiced-trailers.json ',
    ]) {
      expect(
        units.some((u) => u.where.includes(kind)),
        kind
      ).toBe(true);
    }
    // An excused phrase that is no longer there must be taken off the list.
    for (const { where, found } of ALLOWED) {
      expect(units.find((u) => u.where === where)?.text, where).toContain(found);
    }
  });

  it.each(RULES)('$rule', ({ finds, needs, learnersOnly, ofFile }) => {
    const wrong = units
      .filter((u) => !(learnersOnly && u.where.includes('evidence-ledger.jsonl')))
      .filter((u) => !ofFile || ofFile.test(u.where))
      .map((u) => ({ where: u.where, text: withoutAllowed(u) }))
      .filter((u) => finds.test(u.text) && !needs?.test(u.text));
    expect(wrong.map((u) => `${u.where} | ${finds.exec(u.text)?.[0]}`)).toEqual([]);
  });

  it('every card that names a standby person says they never go in to attempt a rescue', () => {
    const cards = units.filter((u) => u.where.includes('field-tools') && /standby/i.test(u.text));
    expect(cards.length).toBeGreaterThan(15);
    const wrong = cards.filter((u) => !u.text.includes('does not go in to attempt a rescue'));
    expect(wrong.map((u) => u.where)).toEqual([]);
  });

  it('the asbestos card has an electrician confirm the power is off before roof entry', () => {
    const card = units.find((u) => u.where.endsWith('aa-ft-2-2-where-to-look.md'))?.text;
    expect(card).toMatch(/licensed electrician confirms the power is off/i);
  });

  it.each([
    'fire-smoke-damage-restoration-fundamentals/field-tools/smoke-migration-survey-sheet.md',
    'asbestos-awareness-for-restoration-technicians/field-tools/aa-ft-2-2-where-to-look.md',
    'whs-fundamentals-for-restoration-and-cleaning-professionals/field-tools/whs-ft-6-1-emergency-plan.md',
    'introduction-to-biological-contaminants-and-treatments/field-tools/m2l1-entry-and-survey-sheet.md',
    'introduction-to-developing-a-drying-protocol/field-tools/m1l1-first-visit-map.md',
    'introduction-to-drying-difficult-materials/field-tools/m3l2-unrolled-map.md',
    'introduction-to-exterior-envelope-drying-strategies/field-tools/m2l2-roof-space-plan.md',
    'introduction-to-exterior-envelope-drying-strategies/field-tools/m5l1-underfloor-sheet.md',
    'introduction-to-hvac-systems-and-drying-strategies/field-tools/m1l1-system-map.md',
    'introduction-to-hvac-systems-and-drying-strategies/field-tools/m2l1-duct-damage-signs.md',
    'introduction-to-large-loss-drying-projects/field-tools/m2l1-first-hours-card.md',
    'level-3-mould-remediation-c5797369/field-tools/l3-2-1-investigation-log.md',
    'level-3-mould-remediation-c5797369/field-tools/l3-4-3-strata-job-pack.md',
    'timber-floor-assessment-restoration/field-tools/tf-5-1-subfloor.md',
    'whs-fundamentals-for-restoration-and-cleaning-professionals/field-tools/whs-ft-5-2-confined-entry.md',
    'category-3-sewage-black-water-remediation/diagrams/pre-entry-hazard-walk.svg',
  ])('the entry card names the standby person: %s', (card) => {
    expect(units.find((u) => u.where.endsWith(card))?.text).toMatch(/trained standby/i);
  });

  it.each([
    'Switch the power off at the board, have the technician seen by a doctor, tag the lead',
    'Electric shock: power off at the board before anyone touches the person',
    'Turn the power off at the mains.',
    'Turn off the power at the board',
    'Switch the supply off at the board',
    'Isolate the circuit at the switchboard',
    'Turn off the circuit at the switchboard',
    'Turn off all power at the switchboard',
    'Isolate the electrical supply at the switchboard',
    'Cut the power at the board',
    'Turn the power off at the meter box',
    'Pull the person away from the lead',
    'Nothing is cut until the asbestos result is back.',
    'Asbestos is just as relevant: before you drill or cut any lining, check for a survey',
    'What is done before any ceiling lining is cut?',
    'What must be true before cutting starts in a 1970s wing?',
    'Whatever the date, test before cutting if unsure.',
    'The next zone is a 1970s wing. Can they start cutting?',
    'Do not open or enter the roof space until your supervisor confirms it is safe.',
    'Before you cut, check that the asbestos result is back',
    'Have it tested for asbestos before you cut.',
    'Asbestos check before cutting, then lift the boards.',
    'Before any cut-out: old adhesive assessed for asbestos',
    'Criterion 1: asbestos check done before cutting',
    'including the asbestos check before any cut; psychrometry',
    'Breaker trips? Do not keep resetting it.',
    'You may open the hinged door of a switchboard and read the labels if the board is dry.',
    '230 × 6.8 ≈ 1,564 W',
    '6.3 A at 230 V (about 1,450 W)',
    '6.5 A at 230 V, about 1,500 W, under the limit',
    '6.3 A, about 1,450 W at 230 V',
    'Nobody resets a tripped board in a wet building',
    'The asbestos check comes before the first cut here as well.',
    'Asbestos check arranged before any cutting for a building from before 2004',
    'If it is a confined space: air tested first, and a trained standby person stays outside.',
    'Switch the air conditioning off at the controller.',
    'Needles, pins and staples: use tongs or puncture-resistant gloves',
    'Risk of falling 5 m or more? Notify WorkSafe before work starts.',
    'Plan no more than 10 A on any outlet or circuit unless an electrician agrees',
  ])('catches the old wording: %s', (text) => {
    expect(RULES.some((r) => r.finds.test(text) && !r.needs?.test(text))).toBe(true);
  });

  it('works the three-phase example in the right unit', () => {
    const level3 = units.find((u) => u.where.includes('3.4 Power for a large job'))?.text ?? '';
    expect((230 * 50) / 1000).toBe(11.5);
    expect(level3).toContain('230 V × 50 A = 11,500 VA. Divide by 1,000: 11.5 kVA');
  });
});
