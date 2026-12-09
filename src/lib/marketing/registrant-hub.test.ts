import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  CEC_REQUIREMENTS,
  INDEPENDENCE_NOTE,
  REGISTRANT_HUB_FAQS,
  RENEWAL_STEPS,
  hubStandardRows,
  planRenewal,
} from './registrant-hub';

describe('planRenewal', () => {
  it('gives a technician four years and 14 CECs', () => {
    const plan = planRenewal({
      level: 'technician',
      cycleStart: '2024-03-01',
      logged: 4,
      today: '2026-12-09',
    });
    expect(plan).toMatchObject({
      required: 14,
      remaining: 10,
      dueDate: '2028-03-01',
      status: 'on-track',
    });
    expect(plan!.daysLeft).toBe(448);
    expect(plan!.perMonth).toBeGreaterThan(0);
  });

  it('gives a master or inspector two years', () => {
    const plan = planRenewal({
      level: 'master-or-inspector',
      cycleStart: '2025-06-01',
      logged: 0,
      today: '2026-12-09',
    });
    expect(plan).toMatchObject({ dueDate: '2027-06-01', remaining: 14, status: 'due-soon' });
  });

  it('marks a met requirement as met, whatever the date', () => {
    const plan = planRenewal({
      level: 'technician',
      cycleStart: '2020-01-01',
      logged: 15,
      today: '2026-12-09',
    });
    expect(plan).toMatchObject({ remaining: 0, perMonth: 0, status: 'met' });
  });

  it('marks a passed due date with hours outstanding as overdue', () => {
    const plan = planRenewal({
      level: 'technician',
      cycleStart: '2020-01-01',
      logged: 3,
      today: '2026-12-09',
    });
    expect(plan!.status).toBe('overdue');
    expect(plan!.daysLeft).toBeLessThan(0);
  });

  it('keeps a 29 February start inside February', () => {
    const plan = planRenewal({
      level: 'master-or-inspector',
      cycleStart: '2024-02-29',
      logged: 0,
      today: '2025-01-01',
    });
    expect(plan!.dueDate).toBe('2026-02-28');
  });

  it('refuses input it cannot trust', () => {
    expect(
      planRenewal({ level: 'technician', cycleStart: '2024-02-30', logged: 0, today: '2026-12-09' })
    ).toBeNull();
    expect(
      planRenewal({ level: 'technician', cycleStart: 'soon', logged: 0, today: '2026-12-09' })
    ).toBeNull();
    expect(
      planRenewal({
        level: 'technician',
        cycleStart: '2024-01-01',
        logged: -1,
        today: '2026-12-09',
      })
    ).toBeNull();
    expect(
      planRenewal({
        level: 'technician',
        cycleStart: '2024-01-01',
        logged: Number.NaN,
        today: '2026-12-09',
      })
    ).toBeNull();
  });
});

describe('registrant hub copy', () => {
  const allCopy = [
    ...REGISTRANT_HUB_FAQS.flatMap((f) => [f.question, f.answer]),
    ...RENEWAL_STEPS,
    INDEPENDENCE_NOTE,
    ...hubStandardRows().flatMap((r) => [r.name, r.title, r.detail]),
  ].join('\n');

  it('never sells IICRC certification, claims third-party approval of CARSI, or submits for the reader', () => {
    // Banned phrases are assembled from parts so this guard file never spells them itself.
    const banned = [
      'accr' + 'edit',
      'IICRC[- ]approved cour' + 'se',
      'IICRC certif' + 'ication cour' + 'se',
      'certified with CA' + 'RSI',
      'CARSI (will )?(submits?|sends?) (your|the) (CEC|certificate)',
    ];
    for (const phrase of banned) expect(allCopy).not.toMatch(new RegExp(phrase, 'i'));
  });

  it('never names a provider the founder has excluded', () => {
    expect(allCopy).not.toMatch(/coach ?8/i);
    const page = readFileSync(
      path.join(process.cwd(), 'app/(public)/registrant-hub/page.tsx'),
      'utf8'
    );
    expect(page).not.toMatch(/coach ?8/i);
  });

  it('links every IICRC rule to iicrc.org', () => {
    for (const rule of Object.values(CEC_REQUIREMENTS)) {
      expect(rule.source).toMatch(/^https:\/\/iicrc\.org\//);
    }
  });

  it('lists the Australian S500 adoption first, then current ANSI editions', () => {
    const rows = hubStandardRows();
    expect(rows[0].name).toBe('AS-IICRC S500:2025');
    expect(rows[0].href).toMatch(/^https:\/\/store\.standards\.org\.au\//);
    expect(rows.map((r) => r.name)).toContain('ANSI/IICRC S220');
    expect(rows.find((r) => r.name === 'ANSI/IICRC S220')!.detail).toBe('2nd edition, 2026.');
  });
});
