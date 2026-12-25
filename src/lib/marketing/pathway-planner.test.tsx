import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PathwayPlanner } from '../../../app/(public)/pathway/PathwayPlanner';
import { isValidCarsiContext, safePathname } from '@/lib/analytics/consent';
import { buildFirstTouch } from '@/lib/analytics/first-touch';
import { INDIVIDUAL_MEMBERSHIP, annualPriceLabel } from '@/lib/lms/membership-prices';
import { budgetEstimate, recommend, roles, startBudget, courseSlugs } from './pathway-planner';

describe('restoration training planner', () => {
  it.each(roles)('orders available matches for $name', (role) => {
    const courses = courseSlugs.map((slug) => ({ slug, title: 'Example' }));
    expect(recommend(role, false, courses).map((c) => c.slug)).toEqual([role.course, role.next]);
    expect(recommend(role, true, courses).map((c) => c.slug)).toEqual([role.next, role.course]);
    expect(
      recommend(role, true, [
        { slug: role.course, title: '   ' },
        { slug: 'unrelated', title: 'Ignore' },
      ])
    ).toEqual([]);
    expect(recommend(role, false, [])).toEqual([]);
  });
  it('distinguishes an unquoted price from a free training event', () => {
    expect(budgetEstimate(startBudget)).toBeNull();
    expect(budgetEstimate({ ...startBudget, quote: '0' })).toEqual({
      annual: INDIVIDUAL_MEMBERSHIP.amountCents,
      external: 0,
    });
  });
  it('accounts for paid time on both sides and rounds each to cents', () => {
    expect(
      budgetEstimate({
        ...startBudget,
        quote: '400.05',
        exam: '50',
        travel: '22.50',
        externalHours: '1.5',
        onlineHours: '2.25',
        rate: '40.01',
        practice: '100',
      })
    ).toEqual({ annual: INDIVIDUAL_MEMBERSHIP.amountCents + 19002, external: 53257 });
  });
  it.each(['-1', '1e4', 'NaN', '1,000', '0.999', ' ', '1000000'])(
    'rejects incomplete or invalid quotes %s',
    (quote) => {
      expect(budgetEstimate({ ...startBudget, quote })).toBeNull();
    }
  );
  it('rounds half a cent up on both learning options', () => {
    expect(
      budgetEstimate({
        ...startBudget,
        quote: '0',
        onlineHours: '0.5',
        externalHours: '0.5',
        rate: '0.01',
      })
    ).toEqual({ annual: INDIVIDUAL_MEMBERSHIP.amountCents + 1, external: 1 });
  });
  it('rejects malformed values before parsing', () => {
    expect(
      budgetEstimate({ ...startBudget, quote: '25', rate: undefined as unknown as string })
    ).toBeNull();
    expect(
      recommend(roles[0], false, [{ slug: roles[0].course, title: null as unknown as string }])
    ).toEqual([]);
    expect(recommend(undefined as unknown as (typeof roles)[0], false, [])).toEqual([]);
  });
  it('rejects impossible annual hours', () => {
    expect(budgetEstimate({ ...startBudget, quote: '0', onlineHours: '8760.01' })).toBeNull();
    expect(budgetEstimate({ ...startBudget, quote: '300', externalHours: '8760.01' })).toBeNull();
  });
  it.each([true, false])(
    'respects the membership gate and uses fixed analytics when enabled=%s',
    (enabled) => {
      const html = renderToStaticMarkup(<PathwayPlanner courses={[]} enabled={enabled} />);
      expect(html).toContain(annualPriceLabel(INDIVIDUAL_MEMBERSHIP));
      expect(html.includes('href="/membership/enrol"')).toBe(enabled);
      expect(html).toContain(enabled ? 'Review yearly membership' : 'Check current pricing');
      expect(html).toContain('href="/courses"');
      expect(html.includes('href="/pricing"')).toBe(!enabled);
      expect(html).toContain(
        'href="https://restoreassist.app/?utm_source=carsi&amp;utm_medium=referral&amp;utm_campaign=perspective_to_purchase&amp;utm_content=report_proof#overview"'
      );
      expect(html).not.toContain('href="https://restoreassist.app/report-check');
      const contexts = Array.from(html.matchAll(/data-carsi-context="([^"]+)"/g), (m) => m[1]);
      expect(contexts).toEqual([
        'hub:pathway:catalogue',
        enabled ? 'hub:pathway:membership' : 'hub:pathway:pricing',
      ]);
      expect(contexts.every(isValidCarsiContext)).toBe(true);
    }
  );
  it('first touch preserves the section without storing raw visitor data', () => {
    const touch = buildFirstTouch({
      referrer: 'https://www.facebook.com/example',
      landingUrl:
        'https://www.carsi.com.au/pathway?utm_medium=organic_social&utm_campaign=perspective_to_purchase&private=example',
      now: new Date(0),
      siteHost: 'www.carsi.com.au',
    });
    expect(touch).toMatchObject({ lp: 'pathway', ref: 'facebook', ch: 'social' });
    expect(JSON.stringify(touch)).not.toContain('example');
    expect(safePathname('/pathway')).toBe('/pathway');
  });
});
