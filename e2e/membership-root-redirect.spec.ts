import { expect, test } from '@playwright/test';

/**
 * LB-D1 / J05: `/membership` must not 404 locally (production audit uses
 * e2e/journeys/j05-membership-landing.spec.ts with PROD_URL).
 */
test.describe('Membership root URL', () => {
  test('/membership redirects to enrol and renders the enrolment h1', async ({ page }) => {
    const res = await page.goto('/membership?utm_source=e2e-local');
    expect(res?.status(), 'initial response').toBeLessThan(400);
    await expect(page).toHaveURL(/\/membership\/enrol\?utm_source=e2e-local$/);
    await expect(page.getByRole('heading', { level: 1, name: /enrol in yearly membership/i })).toBeVisible();
    await expect(page.getByText(/page not found/i)).toHaveCount(0);
  });
});