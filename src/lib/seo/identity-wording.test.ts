/**
 * One organisation name and one spelling-out of the founder's credentials (GP-886, DECISIONS #62).
 *
 * On 25/12/2026 the live About page said "Certified Flooring Organisation and Certified Building
 * Flood Recovery Specialist", which do not exist, and the repository carried four different
 * expansions of CARSI. This reads every tracked text file, so a wrong name cannot come back in a
 * page, a data file, a script or a document.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { pdfText } from '../../../scripts/pdf-text.mjs';

import { CARSI_ENTITY, withCurrentLongName } from './carsi-entity';

const ROOT = join(__dirname, '..', '..', '..');
const TEXT_FILE = /\.(?:tsx?|jsx?|mjs|cjs|json|jsonl|md|mdx|txt|csv|html|ya?ml|svg|sql)$/;

/** Records of what was once said. They keep the old words on purpose. */
const RECORDS = [
  'data/wordpress-export/',
  'docs/rollback/',
  'docs/session-handoffs/',
  'docs/governance/',
  'docs/cec-submissions/README.md',
  'src/lib/seo/identity-wording.test.ts', // the old words are its fixtures
];

/** The certificate keeps its own wording until Phill rules otherwise (DECISIONS #58). */
const CERTIFICATE_FILES = [
  'src/lib/certificate/CertificateArt.tsx',
  'src/components/lms/diagrams/CertificatePreview.tsx',
];

// Words are joined with \s+ so a phrase wrapped over two lines is still found.
const WRONG: { rule: string; re: RegExp; allowed?: string[] }[] = [
  { rule: 'CFO is Certified Forensic Operator', re: /Certified\s+Flooring\s+Organi[sz]ation/i },
  {
    rule: 'CBFRS is Certified Bio-Forensic Restoration Specialist',
    re: /Certified\s+Building\s+Flood/i,
  },
  { rule: 'unproven rarity claim', re: /few\s+holders\s+of\s+both\s+credentials/i },
  { rule: 'retired CARSI name', re: /Cent(?:re|er)\s+for\s+Australian\s+Restoration/i },
  {
    rule: 'retired CARSI name',
    re: /Cent(?:re|er)\s+for\s+Applied\s+Restoration/i,
    allowed: CERTIFICATE_FILES,
  },
  { rule: 'misspelt CARSI name', re: /Restoration\s+Sciences\s+Institute/i },
];

function wrongWording(file: string, text: string): string[] {
  return WRONG.filter(({ re, allowed }) => !allowed?.includes(file) && re.test(text)).map(
    ({ rule }) => `${file}: ${rule}`
  );
}

describe('CARSI name and founder credentials', () => {
  it('no tracked text file carries a wrong name or credential', () => {
    const files = execFileSync('git', ['ls-files', '-z'], {
      cwd: ROOT,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    })
      .split('\0')
      .filter((f) => TEXT_FILE.test(f) && !RECORDS.some((r) => f.startsWith(r)));
    expect(files).toContain('app/(public)/about/page.tsx');
    expect(files).toContain('src/lib/server/assistant-prompt.ts');

    expect(files.flatMap((f) => wrongWording(f, readFileSync(join(ROOT, f), 'utf8')))).toEqual([]);
  }, 60_000);

  it('the public guide PDF carries the right name', async () => {
    const file = 'public/downloads/carsi-government-contractor-guide.pdf';
    const text = await pdfText(join(ROOT, file));
    expect(wrongWording(file, text)).toEqual([]);
    expect(text.replace(/\s+/g, ' ')).toContain(CARSI_ENTITY.longName);
  });

  it.each([
    'Certified Flooring Organisation and Certified Building Flood Recovery Specialist',
    'one of very few holders of both credentials in Australia',
    'Centre for Australian Restoration\n            and Standards Information',
    'Centre for Applied Restoration and Specialist Industries',
    'Cleaning & Restoration Sciences Institute',
  ])('fires on the old wording: %s', (old) => {
    expect(wrongWording('app/x.tsx', old)).not.toEqual([]);
  });

  it('the About page gives both credentials in full', () => {
    const page = readFileSync(join(ROOT, 'app/(public)/about/page.tsx'), 'utf8');
    expect(page).toContain('Certified Forensic Operator (CFO)');
    expect(page).toContain('Certified Bio-Forensic Restoration Specialist (CBFRS)');
  });

  it('course text from the database is shown with the current name', () => {
    expect(CARSI_ENTITY.longName).toBe('Cleaning and Restoration Science Institute');
    expect(
      withCurrentLongName(
        'developed by CARSI — the Centre for Applied Restoration and Specialist Industries.'
      )
    ).toBe('developed by CARSI — the Cleaning and Restoration Science Institute.');
    expect(withCurrentLongName('Carpet cleaning basics.')).toBe('Carpet cleaning basics.');
  });
});
