import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  CEC_REQUIREMENTS,
  IICRC_SOURCES,
  INDEPENDENCE_NOTE,
  REGISTRANT_HUB_FAQS,
  RENEWAL_STEPS,
  RENEWAL_STEP_SOURCES,
  hubStandardRows,
  planRenewal,
  renewalProblem,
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

describe('planRenewal input and arithmetic hardening', () => {
  const base = { level: 'technician', cycleStart: '2022-12-14', logged: 0, today: '2026-12-15' };
  const call = (over: Record<string, unknown>) => planRenewal({ ...base, ...over } as never);

  it('never rounds hours up into a met requirement', () => {
    for (const logged of [13.95, 13.99, 13.999]) {
      const plan = call({ logged });
      expect(plan!.status).not.toBe('met');
      expect(plan!.remaining).toBeGreaterThan(0);
      expect(plan!.logged).toBeLessThan(14);
    }
    expect(call({ logged: 14 })!.status).toBe('met');
    expect(call({ logged: 1.25 })!.logged).toBe(1.2);
  });

  it('refuses a level that is not an own key of the rule table', () => {
    for (const level of ['constructor', 'toString', '__proto__', '', ['technician'], null, 7]) {
      expect(call({ level })).toBeNull();
      expect(renewalProblem({ ...base, level } as never)).toBe('level');
    }
  });

  it('returns null, never throws, for malformed arguments', () => {
    expect(planRenewal(null as never)).toBeNull();
    expect(planRenewal(undefined as never)).toBeNull();
    expect(call({ today: Symbol('x') })).toBeNull();
    expect(call({ cycleStart: Symbol('x') })).toBeNull();
    expect(call({ cycleStart: 20221214 })).toBeNull();
  });

  it('names the reason it refused', () => {
    expect(renewalProblem(base as never)).toBeNull();
    expect(renewalProblem({ ...base, cycleStart: '' } as never)).toBe('cycle-start');
    expect(renewalProblem({ ...base, cycleStart: '2022-02-30' } as never)).toBe('cycle-start');
    expect(renewalProblem({ ...base, cycleStart: '2027-01-01' } as never)).toBe(
      'cycle-start-future'
    );
    expect(renewalProblem({ ...base, logged: null } as never)).toBe('hours-missing');
    expect(renewalProblem({ ...base, logged: -1 } as never)).toBe('hours');
    expect(renewalProblem({ ...base, logged: 1e308 } as never)).toBe('hours');
    expect(renewalProblem({ ...base, today: 'x' } as never)).toBe('today');
  });

  it('refuses a cycle that has not started, and years the date format cannot hold', () => {
    expect(call({ cycleStart: '2027-01-01', logged: 14 })).toBeNull();
    expect(call({ cycleStart: '9999-01-01', today: '9999-06-01' })).toBeNull();
    expect(call({ cycleStart: '0001-01-01' })).toBeNull();
    expect(call({ cycleStart: '2026-12-15' })!.status).toBe('on-track');
  });

  it('counts "due soon" as six calendar months, matching the label', () => {
    const plan = call({ cycleStart: '2023-06-14', today: '2026-12-15' });
    expect(plan!.dueDate).toBe('2027-06-14');
    expect(plan!.status).toBe('due-soon');
    expect(call({ cycleStart: '2023-06-16', today: '2026-12-15' })!.status).toBe('on-track');
  });

  it('gives no monthly pace when less than a month is left', () => {
    expect(call({ cycleStart: '2022-12-15' })!.perMonth).toBeNull();
    expect(call({ cycleStart: '2022-12-14' })!.status).toBe('overdue');
    expect(
      call({ cycleStart: '2024-03-01', today: '2026-12-09', logged: 4 })!.perMonth
    ).toBeGreaterThan(0);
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

describe('registrant hub sourcing', () => {
  it('names the general FAQ as the source of the firm-renewal step', () => {
    expect(RENEWAL_STEP_SOURCES.firmRenewal).toBe(IICRC_SOURCES.generalFaq);
    expect(RENEWAL_STEPS.some((step) => /Certified Firm/.test(step))).toBe(true);
  });
});
