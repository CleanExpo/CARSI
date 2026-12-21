import { defineConfig, devices } from '@playwright/test';

// full-journey-audit (UNI-4148): every journey runs on desktop, tablet and mobile, retries 0.
// From the skills library template (skills/full-journey-audit/templates/playwright/playwright.config.ts),
// with the evidence path set for this repo. Lane A runs it with VERIFIER=claude, lane B with VERIFIER=cursor.
// Production runs are read-only: no sign-up, checkout session, purchase or message.
const baseURL = process.env.PROD_URL || process.env.PREVIEW_URL || 'http://localhost:3000';
const verifier = process.env.VERIFIER || 'claude';
const lane = verifier === 'claude' ? 'a' : 'b';
// Local date (en-CA gives YYYY-MM-DD): a UTC date files an Australian morning run under yesterday.
const auditDir = process.env.AUDIT_DIR || `docs/audit/full-journey/${new Date().toLocaleDateString('en-CA')}`;

export default defineConfig({
  testDir: '.',
  retries: 0,
  timeout: 60_000,
  reporter: [['list'], ['json', { outputFile: `../../${auditDir}/evidence/lane-${lane}/results.json` }]],
  outputDir: `../../${auditDir}/evidence/lane-${lane}/artifacts`,
  use: { baseURL, trace: 'on', screenshot: 'on' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'tablet', use: { ...devices['iPad Pro 11'], browserName: 'chromium' } },
    { name: 'mobile', use: { ...devices['iPhone 15'], browserName: 'chromium' } },
  ],
});
