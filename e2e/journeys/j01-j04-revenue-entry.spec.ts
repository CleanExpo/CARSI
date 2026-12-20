import { test, expect, type Page } from '@playwright/test';

// CARSI money journeys, anonymous and read-only on production.
// Never submits a form that writes (no sign-up, no checkout session, no purchase).

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  return errors;
}

test.describe('J01 catalogue to course enrol page', () => {
  test('home -> courses -> a course -> enrol call to action', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/');
    await expect(page).toHaveTitle(/CARSI/i);
    await page.goto('/courses');
    const courseLinks = page.locator('a[href^="/courses/"]:visible');
    await expect(courseLinks.first()).toBeVisible();
    const href = await courseLinks.first().getAttribute('href');
    await page.goto(href!);
    await expect(page.locator('h1').first()).toBeVisible();
    const enrol = page.locator('a[href*="/enrol"]:visible, button:visible').filter({ hasText: /enrol|enroll|buy|start|get started/i }).first();
    await expect(enrol, 'course page shows an enrol call to action').toBeVisible();
    await page.reload();
    await expect(page.locator('h1').first()).toBeVisible();
    expect(errors, 'no console errors on the journey').toEqual([]);
  });
});

test.describe('J02 pricing to membership enrol', () => {
  test('pricing -> membership enrol page', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/pricing');
    await expect(page.locator('h1').first()).toBeVisible();
    const toEnrol = page.locator('a[href*="membership"]:visible').first();
    await expect(toEnrol, 'pricing links to membership').toBeVisible();
    const href = await toEnrol.getAttribute('href');
    const res = await page.goto(href!);
    expect(res?.status(), `membership link ${href} loads`).toBeLessThan(400);
    await expect(page.locator('h1').first()).toBeVisible();
    expect(errors, 'no console errors on the journey').toEqual([]);
  });
});

test.describe('J03 login page guards empty input', () => {
  test('empty submit is refused on the page', async ({ page }) => {
    const errors = watchErrors(page);
    const posts: string[] = [];
    page.on('request', r => { if (r.method() !== 'GET') posts.push(r.url()); });
    await page.goto('/login');
    const submit = page.locator('form button[type="submit"]:visible, form button:visible').first();
    await expect(submit).toBeVisible();
    await submit.click();
    await page.waitForTimeout(1500);
    await expect(page).toHaveURL(/\/login/);
    expect(errors, 'no console errors').toEqual([]);
  });
});

test.describe('J04 home page links all resolve', () => {
  test('every same-site link on the home page returns under 400', async ({ page, request }) => {
    await page.goto('/');
    const origin = new URL(page.url()).origin;
    const hrefs = await page.locator('a[href]').evaluateAll(as => as.map(a => (a as HTMLAnchorElement).href));
    const bad: string[] = [];
    for (const h of [...new Set(hrefs)].filter(h => h.startsWith(origin) && !h.includes('#'))) {
      const r = await request.get(h, { maxRedirects: 5 });
      if (r.status() >= 400) bad.push(`${r.status()} ${h}`);
    }
    expect(bad, 'broken same-site links on the home page').toEqual([]);
  });
});
