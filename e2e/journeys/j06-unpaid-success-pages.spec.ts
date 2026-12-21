import { test, expect } from '@playwright/test';

// Lane B, 21/12/2026: success URLs opened with no Stripe session_id still tell the
// visitor that payment succeeded. Read-only: no checkout, no email.

const unpaidSuccessPages = [
  {
    path: '/subscribe/success',
    forbidden: [/welcome to carsi pro/i, /subscription is now active/i, /receipt has been sent/i],
  },
  {
    path: '/programs/owner-circle/success',
    forbidden: [/payment received/i, /stripe has processed/i, /confirmation email is on its way/i],
  },
  {
    path: '/events/ccw-roadshow/success',
    forbidden: [/you are booked/i, /payment has been sent through stripe/i, /booking confirmed/i],
  },
  {
    path: '/ccw-training/success',
    forbidden: [/payment succeeded/i, /you're in/i, /confirmation email is on its way/i],
  },
] as const;

test.describe('J06 unpaid success pages do not claim payment', () => {
  for (const entry of unpaidSuccessPages) {
    test(`${entry.path} without session_id does not claim a completed payment`, async ({ page }) => {
      await page.goto(entry.path);
      await expect(page.locator('h1').first()).toBeVisible({ timeout: 15_000 });
      const body = await page.locator('body').innerText();
      for (const pattern of entry.forbidden) {
        expect(body, `${entry.path} must not claim ${pattern}`).not.toMatch(pattern);
      }
    });
  }
});
