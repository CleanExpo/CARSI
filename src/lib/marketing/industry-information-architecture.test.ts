import fs from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { industryHubCards } from '@/lib/marketing/industry-hub';
import { industryHubSupplementalCards, industrySupplementalSlugs } from '@/lib/marketing/industry-hub-supplemental';
import { industryPageLabels } from '@/lib/marketing/industry-page-labels';
import { industryRoleBridges, roleGuideForIndustry } from '@/lib/marketing/industry-role-bridge';

const industriesDir = path.join(process.cwd(), 'app/(public)/industries');

describe('industry information architecture', () => {
  it('lists every industry route on the hub (primary or supplemental)', () => {
    const routeSlugs = fs
      .readdirSync(industriesDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();
    const hubSlugs = new Set(industryHubCards.map((c) => c.slug));
    for (const slug of routeSlugs) {
      expect(hubSlugs.has(slug) || industrySupplementalSlugs.has(slug), slug).toBe(true);
    }
    expect(routeSlugs.length).toBe(24);
  });

  it('has breadcrumb labels for every industry slug', () => {
    for (const slug of Object.keys(industryPageLabels)) {
      expect(industryPageLabels[slug]?.length).toBeGreaterThan(0);
    }
    expect(Object.keys(industryPageLabels).length).toBe(
      industryHubCards.length + industryHubSupplementalCards.length
    );
  });

  it('wires industry pages with IndustryPageLayout slug for discovery footer', () => {
    const routeSlugs = fs
      .readdirSync(industriesDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name);
    for (const slug of routeSlugs) {
      const pagePath = path.join(industriesDir, slug, 'page.tsx');
      const source = fs.readFileSync(pagePath, 'utf8');
      expect(source, slug).toContain(`<IndustryPageLayout slug="${slug}">`);
    }
  });

  it('keeps role bridges on distinct intents without orphan industries', () => {
    for (const bridge of industryRoleBridges) {
      expect(industryPageLabels[bridge.industrySlug]).toBeTruthy();
      expect(roleGuideForIndustry(bridge.industrySlug)?.roleGuideSlug).toBe(bridge.roleGuideSlug);
    }
  });
});