import { expect, test } from '@playwright/test';

/**
 * Yearly membership marketing page at `/membership` (legacy `/subscribe` redirects here).
 */
test.describe('Membership root URL', () => {
  test('/membership renders the yearly membership hero', async ({ page }) => {
    const res = await page.goto('/membership?utm_source=e2e-local');
    expect(res?.status(), 'initial response').toBeLessThan(400);
    await expect(page).toHaveURL(/\/membership\?utm_source=e2e-local$/);
    await expect(page.getByRole('heading', { level: 1, name: /every course/i })).toBeVisible();
    await expect(page.getByText(/page not found/i)).toHaveCount(0);
  });

  test('/subscribe redirects to /membership', async ({ page }) => {
    await page.goto('/subscribe');
    await expect(page).toHaveURL(/\/membership$/);
  });
});