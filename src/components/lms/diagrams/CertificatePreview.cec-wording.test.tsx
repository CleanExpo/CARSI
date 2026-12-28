import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

// The frozen list of 27/08/2026, so a renewal or a hold on the real register cannot change this test.
vi.mock(
  '../../../../data/seed/cec-approvals.json',
  () => import('../../../../config/fixtures/cec-approvals-2026-08-27.json')
);

import { CertificatePreview } from '@/components/lms/diagrams/CertificatePreview';
import { getApprovedCecHours } from '@/lib/seed/cec-approvals';
import { certificateCecWordingForCourse } from '@/lib/server/certificate-cec-wording';

/**
 * GP-757: the on-screen certificate (public verify page and learner dashboard) carries the same
 * IICRC rule as the printed one. Its wording is computed on the server from the approvals
 * register and passed in; the client component never decides it from an hours number.
 */

const NOT_APPROVED_SLUG = 'water-damage-restoration-fundamentals';
const APPROVED_SLUG = 'introduction-to-porous-materials-drying';

function text(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function renderPreview(courseSlug: string): string {
  // Only the required wording is passed: every other prop takes its default, so a default that
  // names the IICRC would show here.
  return text(
    renderToStaticMarkup(
      <CertificatePreview
        cecWording={certificateCecWordingForCourse(courseSlug, {
          firstCompletedAt: null,
          completedAt: new Date('2026-03-01T00:00:00Z'),
        })}
      />
    )
  );
}

describe('on-screen certificate IICRC and CEC wording (GP-757)', () => {
  it('a certificate for a course not on the approvals register renders no IICRC text', () => {
    const out = renderPreview(NOT_APPROVED_SLUG);
    expect(out).toContain('Certificate of Completion');
    expect(out).not.toMatch(/IICRC/i);
    expect(out).not.toMatch(/\bCECs?\b/);
  });

  it('a certificate for a registry-approved course renders "Course approved for IICRC CECs" with the register hours', () => {
    const hours = getApprovedCecHours(APPROVED_SLUG)!;
    const out = renderPreview(APPROVED_SLUG);
    expect(out).toContain('Course approved for IICRC CECs');
    expect(out).toContain('IICRC Approved CEC Provider · carsi.com.au');
    expect(out).toContain(`${hours} IICRC CEC hour${hours === 1 ? '' : 's'}`);
  });

  it('no certificate renders "Accredited"', () => {
    for (const slug of [NOT_APPROVED_SLUG, APPROVED_SLUG]) {
      expect(renderPreview(slug)).not.toMatch(/accredit/i);
    }
  });
});
