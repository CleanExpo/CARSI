// @vitest-environment jsdom
import { existsSync } from 'node:fs';

import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import course from '../../../data/courses/introduction-to-psychrometry-science-and-calculations/v1-draft/courses-catalog.json';
import { splitFieldLesson } from '@/lib/lms/field-lesson';
import { parseLessonResources, isPsychrometricPractice } from '@/lib/lms/lesson-resources';
import { parsePsychrometricPractice, valuesForMode } from '@/lib/lms/psychrometric-practice';
import { LessonPlayer } from './LessonPlayer';
import { practiceAnswer } from './PsychrometricPractice';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const lessons = course.courses[0].modules
  .flatMap((m) => m.lessons)
  .filter((l) => l.contentType === 'text');

let root: Root | null = null;
let host: HTMLElement | null = null;
function show(body: string, resources: unknown) {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  act(() =>
    root?.render(
      createElement(LessonPlayer, {
        enrolled: true,
        resources: parseLessonResources(resources),
        lesson: {
          id: 'l1',
          title: 'A lesson',
          content_type: 'text',
          content_body: body,
          drive_file_id: null,
          duration_minutes: null,
          is_preview: false,
          order_index: 0,
          course_id: 'c1',
        },
      })
    )
  );
  return host;
}
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

describe('field lesson layout', () => {
  it('has the eight drafted lessons to check', () => expect(lessons).toHaveLength(8));

  it.each(lessons.map((l) => [l.title, l] as const))(
    'shows every part of "%s"',
    (_title, lesson) => {
      const page = show(lesson.contentBody, lesson.resources);
      expect(page.querySelectorAll('h1')).toHaveLength(1);
      const headings = [...page.querySelectorAll('h2')].map((h) => h.textContent);
      for (const part of [
        'On the job',
        'The idea',
        'See it',
        'Do it in metric',
        'Check yourself',
        'Takeaway',
      ]) {
        expect(headings).toContain(part);
      }
      // The picture opens the lesson, the diagram follows, and neither is lost or repeated.
      expect(page.querySelectorAll('img[src$=".webp"]')).toHaveLength(1);
      expect(page.querySelectorAll('img[src$=".svg"]')).toHaveLength(1);
      expect(page.querySelectorAll('[data-testid="psychrometric-practice"]')).toHaveLength(1);
      expect(page.querySelector('a[href$=".pdf"]')).not.toBeNull();
    }
  );

  it('moves the answer when a slider moves', () => {
    const lesson = lessons.find((l) => l.title.startsWith('How much water is your'));
    const page = show(lesson?.contentBody ?? '', lesson?.resources);
    const practice = page.querySelector('[data-testid="psychrometric-practice"]');
    expect(practice?.textContent).toContain('54 L/day');
    const airflow = page.querySelector<HTMLInputElement>('input[id$="airflow"]');
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(
        airflow,
        '250'
      );
      airflow?.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(practice?.textContent).toContain('27 L/day');
  });

  it('draws two very wet readings at different heights', () => {
    const page = show(lessons[0].contentBody, [
      {
        kind: 'psychrometric-practice',
        mode: 'compare',
        presets: [{ label: 'Hot', values: { t: 45, rh: 100, t2: 45, rh2: 80 } }],
      },
    ]);
    const chart = page.querySelector('[data-testid="psychrometric-practice"] svg.w-full');
    const heights = [...(chart?.querySelectorAll('circle') ?? [])].map((c) =>
      Number(c.getAttribute('cy'))
    );
    expect(heights).toHaveLength(2);
    expect(heights[1] - heights[0]).toBeGreaterThan(30);
    expect(Math.min(...heights)).toBeGreaterThan(0);
    // Each mark is named, with its reading, in the key above the chart.
    const key = page.querySelector('[data-testid="psychrometric-practice"] ul')?.textContent;
    expect(key).toContain('In 45 °C, 65.0 g/kg');
    expect(key).toContain('Out 45 °C, 50.9 g/kg');
  });

  it('leaves a lesson without practice exactly as it was', () => {
    const page = show(lessons[0].contentBody, [{ label: 'Card', url: '/card.pdf' }]);
    expect(page.querySelector('article')).toBeNull();
    expect(page.querySelector('h1')?.textContent).toBe('A lesson');
    expect(page.textContent).toContain('On the job');
  });

  it('falls back to the ordinary page when a part is missing, with nothing lost', () => {
    const body = lessons[0].contentBody.replace('<h3>Takeaway</h3>', '');
    const page = show(body, lessons[0].resources);
    expect(page.querySelector('article')).toBeNull();
    expect(page.textContent).toContain('Run the job on g/kg');
    expect(page.querySelector('[data-testid="psychrometric-practice"]')).not.toBeNull();
  });

  it('strips scripts from lesson copy before it is split', () => {
    const body = lessons[0].contentBody.replace(
      '<h3>The idea</h3>',
      '<h3>The idea</h3><script>window.bad = 1</script><img src="x" onerror="window.bad = 1">'
    );
    const page = show(body, lessons[0].resources);
    expect(page.querySelector('article')).not.toBeNull();
    expect(page.innerHTML).not.toMatch(/<script|onerror/i);
  });
});

describe('lesson files', () => {
  it('every picture, diagram and card a lesson points at is really there, with its size reserved', () => {
    for (const lesson of lessons) {
      const urls = [...lesson.contentBody.matchAll(/(?:src|href)="(\/[^"]+)"/g)].map((m) => m[1]);
      expect(urls.length).toBeGreaterThanOrEqual(3);
      for (const url of urls) expect(existsSync(`public${url}`), url).toBe(true);
      const images = lesson.contentBody.match(/<img[^>]*>/g) ?? [];
      for (const img of images) expect(img).toMatch(/width="\d+" height="\d+"/);
    }
  });
});

describe('splitFieldLesson', () => {
  it('refuses a repeated part rather than dropping one of them', () => {
    expect(splitFieldLesson(`${lessons[0].contentBody}<h3>The idea</h3><p>Again</p>`)).toBeNull();
  });
});

describe('practice resource', () => {
  const good = {
    kind: 'psychrometric-practice',
    mode: 'removal',
    presets: [{ label: 'A', values: { t: 26, rh: 62, t2: 40, rh2: 20, airflow: 500 } }],
  };

  it('is dropped, never shown broken, when a value is missing, out of range or not a number', () => {
    for (const values of [
      { t: 26, rh: 62 },
      { ...good.presets[0].values, rh: 0 },
      { ...good.presets[0].values, t: 26.4 },
      { ...good.presets[0].values, airflow: 520 },
      { ...good.presets[0].values, t: '26' },
      null,
    ]) {
      expect(parsePsychrometricPractice({ ...good, presets: [{ label: 'A', values }] })).toBeNull();
    }
    expect(parsePsychrometricPractice({ ...good, mode: 'other' })).toBeNull();
    expect(parsePsychrometricPractice(good)).not.toBeNull();
  });

  it('every drafted preset survives parsing', () => {
    for (const lesson of lessons) {
      const raw = lesson.resources.find((r) => r.kind === 'psychrometric-practice') as {
        presets: unknown[];
      };
      const parsed = parseLessonResources(lesson.resources).find(isPsychrometricPractice);
      expect(parsed?.presets).toHaveLength(raw.presets.length);
    }
  });
});

describe('practiceAnswer', () => {
  const names: [string, string] = ['Inside', 'Outside'];
  it('gives the answers the lessons print', () => {
    expect(practiceAnswer({ mode: 'read', names }, { t: 24, rh: 72 }).headline).toBe('13.5 g/kg');
    expect(practiceAnswer({ mode: 'vpd', names }, { t: 24, rh: 90 }).headline).toBe('0.30 kPa');
    expect(practiceAnswer({ mode: 'vpd', names }, { t: 24, rh: 50 }).headline).toBe('1.49 kPa');
    expect(practiceAnswer({ mode: 'read', names }, { t: 25, rh: 78 }).headline).toBe('15.6 g/kg');
    expect(
      practiceAnswer({ mode: 'removal', names }, { t: 24, rh: 58, t2: 32, rh2: 32, airflow: 400 })
        .headline
    ).toBe('14.9 L/day');
    expect(
      practiceAnswer({ mode: 'compare', names }, { t: 24, rh: 72, t2: 24, rh2: 68 }).headline
    ).toBe('0.8 g/kg less');
  });
  it('separates wet, too close and dry surfaces', () => {
    expect(
      practiceAnswer({ mode: 'surface', names }, { t: 24, rh: 72, surface: 17 }).headline
    ).toBe('It will sweat');
    expect(
      practiceAnswer({ mode: 'surface', names }, { t: 22, rh: 60, surface: 15 }).headline
    ).toBe('Close: watch it');
    expect(
      practiceAnswer({ mode: 'surface', names }, { t: 24, rh: 50, surface: 17 }).headline
    ).toBe('No condensation');
  });
  it('does not let rounding turn a warning into an all-clear', () => {
    // Dew point 8.04 °C, so a 10 °C surface has 1.96 °C to spare: inside the 2 °C warning.
    expect(
      practiceAnswer({ mode: 'surface', names }, { t: 20, rh: 46, surface: 10 }).headline
    ).toBe('Close: watch it');
  });
  it('never shows a verdict its own numbers contradict, at any slider position', () => {
    for (let t = 5; t <= 45; t += 1) {
      for (let rh = 10; rh <= 100; rh += 1) {
        for (let surface = 0; surface <= 40; surface += 1) {
          const { headline, detail } = practiceAnswer(
            { mode: 'surface', names },
            { t, rh, surface }
          );
          const shown = Number(detail.match(/dew point is (-?[\d.]+)/)?.[1]);
          const gap = Number((surface - shown).toFixed(1));
          const expected =
            gap < 0 ? 'It will sweat' : gap <= 2 ? 'Close: watch it' : 'No condensation';
          if (headline !== expected)
            throw new Error(`${t}/${rh}/${surface}: ${headline}, ${detail}`);
        }
      }
    }
  });
  it('gives the same verdict in both tools when two readings are almost equal', () => {
    const v = { t: 20, rh: 56, t2: 31, rh2: 29, airflow: 500 };
    expect(practiceAnswer({ mode: 'compare', names }, v).headline).toBe('Too close to tell');
    expect(practiceAnswer({ mode: 'removal', names }, v).headline).toBe('Too close to tell');
  });
  it('never claims removal when the outlet is wetter', () => {
    expect(
      practiceAnswer({ mode: 'removal', names }, { t: 22, rh: 40, t2: 30, rh2: 60, airflow: 500 })
        .headline
    ).toBe('0 L/day');
  });
  it('knows which values each mode needs', () => {
    expect(valuesForMode('surface')).toContain('surface');
    expect(valuesForMode('read')).toEqual(['t', 'rh']);
  });

  it('never turns text hidden in an attribute into live markup', () => {
    // How an older browser hands back sanitised HTML: `<` is not escaped inside the attribute.
    const heads = [
      'The idea',
      'See it',
      'Do it in metric',
      'Field download',
      'Check yourself',
      'Takeaway',
    ];
    const hidden = `<h3>On the job</h3><img src=x onerror=alert(1)>A${heads.map((h) => `<h3>${h}</h3>text`).join('')}`;
    const sections = splitFieldLesson(`<p>hi</p><a href="/x" title="${hidden}">x</a>`);
    expect(sections?.parts['On the job']).toContain('<img');
    expect(JSON.stringify(sections)).not.toContain('onerror');
  });

  it('keeps the blank lines at the top of preformatted text', () => {
    const parts = [
      'The idea',
      'See it',
      'Do it in metric',
      'Field download',
      'Check yourself',
      'Takeaway',
    ];
    const body = (pre: string) =>
      `<h3>On the job</h3>${pre}${parts.map((h) => `<h3>${h}</h3><p>text</p>`).join('')}`;
    const read = (html: string) => {
      const box = document.createElement('div');
      box.innerHTML = html;
      return box.querySelector('pre')?.textContent;
    };
    const title = (html: string) => {
      const box = document.createElement('div');
      box.innerHTML = html;
      return box.querySelector('pre')?.title;
    };
    for (const pre of [
      '<pre>\n\n\nA</pre>',
      '<pre title="a>b">\n\n\nA</pre>',
      '<pre title="a>\nb">A</pre>',
    ]) {
      const split = splitFieldLesson(body(pre))?.parts['On the job'] ?? '';
      expect(read(split)).toBe(read(pre));
      expect(title(split)).toBe(title(pre));
    }
  });

  it('shows the same dew point in the answer and the key', () => {
    const page = show(lessons[0].contentBody, [
      {
        kind: 'psychrometric-practice',
        mode: 'surface',
        presets: [{ label: 'Cold', values: { t: 5, rh: 70, surface: 0 } }],
      },
    ]);
    const key = page.querySelector('[data-testid="psychrometric-practice"] ul')?.textContent;
    expect(key).toContain('Dew point 0.0 °C');
    expect(page.textContent).toContain('the dew point is 0.0 °C');
    expect(page.textContent).not.toContain('-0.0');
  });

  it('still accepts a surface at freezing point', () => {
    const raw = {
      mode: 'surface',
      presets: [{ label: 'Cold', values: { t: 20, rh: 50, surface: 0 } }],
    };
    expect(parsePsychrometricPractice(raw)?.presets).toHaveLength(1);
  });
});
