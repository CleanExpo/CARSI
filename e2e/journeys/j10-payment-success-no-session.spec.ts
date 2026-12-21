import { test, expect } from '@playwright/test';

// Lane B, 21/12/2026: opening a course payment-success URL with no session_id
// ends on the heading "Payment successful" after confirm returns 401.
// Read-only besides the page's own confirm POST, which production already makes.

test.describe('J10 course payment-success without a session', () => {
  test('does not tell an unpaid visitor that payment succeeded', async ({ page }) => {
    await page.goto('/courses/water-damage-restoration-fundamentals/payment-success');
    const heading = page.locator('h1').first();
    await expect(heading).toBeVisible({ timeout: 15_000 });
    await expect(heading).not.toHaveText(/confirming enrolment/i, { timeout: 15_000 });
    await expect(heading, 'unpaid visit must not be titled Payment successful').not.toHaveText(
      /payment successful/i
    );
    await expect(page.getByText(/payment successful/i)).toHaveCount(0);
  });
});
