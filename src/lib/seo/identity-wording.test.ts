/**
 * One organisation name and one spelling-out of the founder's credentials (GP-886, DECISIONS #62).
 *
 * On 25/12/2026 the live About page said "Certified Flooring Organisation and Certified Building
 * Flood Recovery Specialist", which do not exist, and the repository carried several
 * expansions of CARSI. This reads every tracked text, Office and PDF file, so a wrong name cannot
 * come back in a page, a data file, a script or a document.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { pdfText } from '../../../scripts/pdf-text.mjs';

import { CARSI_ENTITY, withCurrentLongName } from './carsi-entity';

const ROOT = join(__dirname, '..', '..', '..');
const TEXT_FILE = /\.(?:tsx?|jsx?|mjs|cjs|json|jsonl|md|mdx|txt|csv|html|ya?ml|svg|sql)$/;
const OFFICE_FILE = /\.(?:docx|xlsx|pptx)$/;

/** Records of what was once said. They keep the old words on purpose. */
const RECORDS = [
  'data/wordpress-export/',
  'docs/rollback/',
  'docs/session-handoffs/',
  'docs/governance/',
  'docs/plans/archive/',
  'docs/compliance/licence-inventory.csv', // quotes source lines, carsi-entity.ts among them
  'docs/cec-submissions/README.md',
  'src/lib/seo/identity-wording.test.ts', // the old words are its fixtures
  'src/lib/seo/carsi-entity.ts', // lists the retired names it corrects
];

/** The certificate keeps its own wording until Phill rules otherwise (DECISIONS #58, GP-887). */
const CERTIFICATE_FILES = [
  'src/lib/certificate/CertificateArt.tsx',
  'src/components/lms/diagrams/CertificatePreview.tsx',
];

// Words are joined with \s+ so a phrase wrapped over two lines is still found.
const WRONG: { rule: string; re: RegExp }[] = [
  { rule: 'CFO is Certified Forensic Operator', re: /Certified\s+Flooring\s+Organi[sz]ation/i },
  {
    rule: 'CBFRS is Certified Bio-Forensic Restoration Specialist',
    re: /Certified\s+Building\s+Flood/i,
  },
  { rule: 'unproven rarity claim', re: /few\s+holders\s+of\s+both\s+credentials/i },
];

/** Anything shaped like a spelling-out of CARSI. Only the current name is allowed through. */
const NAME_SHAPE =
  /Cent(?:re|er)\s+for\s+\w+\s+Restoration\b|Cleaning\s+(?:and|&amp;|&)\s+Restoration\s+(?:\w+\s+){0,2}Institute\b(?:\s+of\s+Australia)?/gi;

function wrongWording(file: string, text: string): string[] {
  const names = [...text.matchAll(NAME_SHAPE)]
    .map(([name]) => name.replace(/\s+/g, ' '))
    .filter(
      (name) =>
        name.toLowerCase() !== CARSI_ENTITY.longName.toLowerCase() &&
        !(CERTIFICATE_FILES.includes(file) && name === 'Centre for Applied Restoration')
    );
  return [
    ...WRONG.filter(({ re }) => re.test(text)).map(({ rule }) => rule),
    ...names.map((name) => `wrong CARSI name "${name}"`),
  ].map((found) => `${file}: ${found}`);
}

function trackedFiles(kind: RegExp): string[] {
  return execFileSync('git', ['ls-files', '-z'], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
    .split('\0')
    .filter((f) => kind.test(f) && !RECORDS.some((r) => f.startsWith(r)));
}

/** Every word in an Office file: its XML parts with paragraph ends kept and tags removed. */
function officeText(file: string): string {
  return execFileSync('unzip', ['-p', join(ROOT, file), '*.xml'], {
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
  })
    .replace(/<\/(?:w:p|a:p|si)>/g, '\n')
    .replace(/<[^>]+>/g, '');
}

describe('CARSI name and founder credentials', () => {
  it('no tracked text file carries a wrong name or credential', () => {
    const files = trackedFiles(TEXT_FILE);
    expect(files).toContain('app/(public)/about/page.tsx');
    expect(files).toContain('src/lib/server/assistant-prompt.ts');

    expect(files.flatMap((f) => wrongWording(f, readFileSync(join(ROOT, f), 'utf8')))).toEqual([]);
  }, 60_000);

  it('no tracked Office file carries a wrong name or credential', () => {
    const files = trackedFiles(OFFICE_FILE);
    // Course text is seeded from this one, and it states the name: proof the reader reads.
    const seed = 'data/CARSI_WHS_Compliance_Courses.docx';
    expect(files).toContain(seed);
    expect(officeText(seed)).toContain(CARSI_ENTITY.longName);
    expect(files.flatMap((f) => wrongWording(f, officeText(f)))).toEqual([]);
  }, 60_000);

  it('no tracked PDF carries a wrong name or credential', async () => {
    const guide = 'public/downloads/carsi-government-contractor-guide.pdf';
    const files = trackedFiles(/\.pdf$/);
    expect(files).toContain(guide);
    for (const file of files) {
      const text = await pdfText(join(ROOT, file));
      expect(wrongWording(file, text)).toEqual([]);
      if (file === guide) expect(text.replace(/\s+/g, ' ')).toContain(CARSI_ENTITY.longName);
    }
  }, 60_000);

  it.each([
    'Certified Flooring Organisation and Certified Building Flood Recovery Specialist',
    'one of very few holders of both credentials in Australia',
    'Centre for Australian Restoration\n            and Standards Information',
    'Centre for Applied Restoration and Specialist Industries',
    'Cleaning & Restoration Sciences Institute',
    'Cleaning &amp; Restoration Science Institute',
    'Cleaning and Restoration Standards Institute of Australia',
    'Centre for Accredited Restoration & Specialised Industry',
  ])('fires on the old wording: %s', (old) => {
    expect(wrongWording('app/x.tsx', old)).not.toEqual([]);
  });

  it('the About page gives both credentials in full', () => {
    const page = readFileSync(join(ROOT, 'app/(public)/about/page.tsx'), 'utf8');
    expect(page).toContain('Certified Forensic Operator (CFO)');
    expect(page).toContain('Certified Bio-Forensic Restoration Specialist (CBFRS)');
  });

  it.each([
    'Centre for Australian Restoration and Standards Information',
    'Centre for Applied Restoration and Specialist Industries',
    'Centre for Applied\nRestoration and\u00a0Specialist Industries',
    'Centre for Applied Restoration &amp; Specialist<br />Industries',
    'Centre for Accredited Restoration & Specialised Industry',
    'Cleaning and Restoration Standards Institute of Australia',
    'Cleaning & Restoration Sciences Institute',
    'Cleaning And Restoration Skills Institute',
  ])('stored course text is corrected: %s', (old) => {
    expect(withCurrentLongName(`By CARSI — the ${old}.`)).toBe(
      'By CARSI — the Cleaning and Restoration Science Institute.'
    );
  });

  it('leaves other course text alone', () => {
    expect(withCurrentLongName('Work in the cleaning and restoration industry.')).toBe(
      'Work in the cleaning and restoration industry.'
    );
    expect(withCurrentLongName(null)).toBeNull();
  });
});
