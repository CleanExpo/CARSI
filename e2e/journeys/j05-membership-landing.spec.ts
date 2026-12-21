import { test, expect } from '@playwright/test';

// Audit-only: records open defect LB-D1 on the live site. It runs only with PROD_URL set (the full-journey-audit lanes),
// so CI's local e2e job does not run a spec that is expected to fail until LB-D1 is fixed.
test.skip(!process.env.PROD_URL, 'audit spec for open defect LB-D1: runs only against the live site (PROD_URL)');

// Lane B, 21/12/2026: /membership is a natural membership URL. Production returns 404
// while /membership/enrol and /subscribe both load. Read-only.

test.describe('J05 membership landing URL', () => {
  test('/membership is a real membership page, not a 404', async ({ page }) => {
    const res = await page.goto('/membership');
    expect(res?.status(), '/membership HTTP status').toBeLessThan(400);
    await expect(page.locator('h1').first()).toBeVisible();
    await expect(page.locator('h1').first()).not.toHaveText(/page not found/i);
    await expect(page.getByText(/page not found/i)).toHaveCount(0);
  });
});
