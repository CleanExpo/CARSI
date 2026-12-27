import Link from 'next/link';
import { Award, Building2, CheckCircle2, Download, PartyPopper } from 'lucide-react';

import { CertificatePreview } from '@/components/lms/diagrams/CertificatePreview';
import { ReviewAsk } from '@/components/lms/ReviewAsk';
import { dash } from '@/lib/dashboard-light-ui';
import { FLOOR_CARE_ONBOARDING_SLUG, isOnboardingCourse, ONBOARDING_BRAND } from '@/lib/onboarding/enterprise';
import type { PublicCredentialJson } from '@/lib/server/credential-public';

type Props = {
  credential: PublicCredentialJson;
  credentialId: string;
  /** Set when redirected immediately after finishing the course. */
  justCompleted?: boolean;
  courseSlug?: string | null;
  /** Learner's own credential page only: show the review ask (server decides eligibility). */
  showReviewAsk?: boolean;
  cecSubmissionStatus?: string | null;
  cecSubmittedAt?: string | null;
};

export function CredentialVerificationPageContent({
  credential,
  credentialId,
  justCompleted = false,
  courseSlug,
  showReviewAsk = false,
  cecSubmissionStatus = null,
  cecSubmittedAt = null,
}: Props) {
  const pdfUrl = `/api/lms/credentials/${encodeURIComponent(credentialId)}?pdf=1`;
  // A sent submission row alone is not enough to name the IICRC: the course must be approved on
  // the register now. An old row, or a course since taken off the register, shows no banner (GP-757).
  const cecSubmitted =
    cecSubmissionStatus === 'sent' && credential.certificate_wording.approved;
  const isOnboardingCredential =
    courseSlug != null &&
    isOnboardingCourse({ slug: courseSlug });
  const onboardingHubHref =
    courseSlug && courseSlug !== FLOOR_CARE_ONBOARDING_SLUG
      ? `/dashboard/onboarding/${courseSlug}`
      : `/dashboard/onboarding/${FLOOR_CARE_ONBOARDING_SLUG}`;
  const cecSubmittedLabel = cecSubmittedAt
    ? new Date(cecSubmittedAt).toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : null;

  return (
    <div className="w-full max-w-6xl">
      {justCompleted ? (
        <div className="mt-6 rounded-xl border border-slate-200 bg-white px-5 py-6 sm:px-8" role="status">
          {isOnboardingCredential ? <p className={dash.eyebrow}>{ONBOARDING_BRAND}</p> : null}
          <p className="flex flex-wrap items-center gap-2 text-lg font-semibold text-slate-900">
            <PartyPopper className="h-5 w-5 text-amber-500" aria-hidden />
            {isOnboardingCredential ? 'Operational readiness achieved' : 'Course completed'}
          </p>
          <p className="mt-2 text-sm text-slate-600">
            You finished{' '}
            <span className="font-medium text-slate-900">
              {credential.course_title?.replace(`${ONBOARDING_BRAND} — `, '')}
            </span>
            . View your certificate below.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            {isOnboardingCredential ? (
              <Link href={onboardingHubHref} className={dash.btnSecondary}>
                <Building2 className="h-4 w-4" aria-hidden />
                Program hub
              </Link>
            ) : (
              <Link href="/dashboard/courses" className={dash.btnSecondary}>
                Find your next course
              </Link>
            )}
          </div>
        </div>
      ) : null}

      {showReviewAsk && courseSlug && !isOnboardingCredential ? <ReviewAsk slug={courseSlug} /> : null}

      {cecSubmitted ? (
        <div
          className="mt-6 flex items-start gap-3 rounded-2xl border border-sky-500/25 bg-sky-500/10 px-5 py-4"
          role="status"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-sky-300" aria-hidden />
          <div>
            <p className="font-medium text-sky-100">CEC submitted to IICRC</p>
            <p className="mt-1 text-sm text-sky-100/75">
              Your certificate was emailed to IICRC Renewals
              {cecSubmittedLabel ? ` on ${cecSubmittedLabel}` : ''}. Keep this page as your
              verification record.
            </p>
          </div>
        </div>
      ) : null}

      <header className="mt-8 text-center">
        <p className="text-[11px] font-semibold tracking-[0.2em] text-[#146fc2] uppercase">
          {isOnboardingCredential ? 'Program credential' : 'Certificate'}
        </p>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">{credential.course_title}</h1>
        <p className="mt-1 text-sm text-slate-500">{credential.student_name}</p>
      </header>

      <section className="mt-8">
        <CertificatePreview
          studentName={credential.student_name ?? undefined}
          courseName={credential.course_title ?? undefined}
          discipline={credential.discipline ?? credential.iicrc_discipline ?? undefined}
          credentialId={credentialId}
          cecWording={credential.certificate_wording}
          completedDate={
            credential.completed_at
              ? new Date(credential.completed_at).toLocaleDateString('en-AU', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })
              : undefined
          }
          issuedDate={
            credential.issued_date
              ? new Date(credential.issued_date).toLocaleDateString('en-AU', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })
              : undefined
          }
        />
        {credential.completed_again_at ? (
          <p className="mt-3 text-center text-sm text-slate-600">
            Completed again on{' '}
            {new Date(credential.completed_again_at).toLocaleDateString('en-AU', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
            . The certificate shows the first completion.
          </p>
        ) : null}
      </section>

      {/* What this credential is — and is not.
          A blind critic named the asymmetry: every protective statement lived on the marketing
          page, which is the one surface a third party never opens. THIS page is the credential's
          point of use — an employer, insurer or loss adjuster arrives here decoupled from all that
          copy. A designation name alone ("CARSI Water Restoration Practitioner") reads exactly like
          a trade certification, so without this the product is disclaimed and the artifact is not,
          and the misleading happens where the stakes are highest.
          The statement comes from the certificate wording owner (GP-757): it names the IICRC only
          for a course the approvals register lists as approved. */}
      <section
        className="mt-8 rounded-2xl border border-slate-200 bg-slate-50 px-5 py-4"
        aria-labelledby="credential-scope-heading"
      >
        <h2 id="credential-scope-heading" className="text-sm font-semibold text-slate-900">
          What this credential is
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">{credential.certificate_wording.scopeStatement}</p>
      </section>

      <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
        <a
          href={pdfUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-500"
        >
          <Download className="h-4 w-4" aria-hidden />
          Download certificate (PDF)
        </a>
        <Link
          href="/dashboard/student/credentials"
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-6 py-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
        >
          <Award className="h-4 w-4 text-[#146fc2]" aria-hidden />
          All credentials
        </Link>
        {courseSlug ? (
          <Link
            href={`/dashboard/learn/${encodeURIComponent(courseSlug)}`}
            className="inline-flex items-center justify-center rounded-lg border border-white/10 px-6 py-3 text-sm text-white/60 transition-colors hover:text-white"
          >
            Back to course
          </Link>
        ) : null}
      </div>
    </div>
  );
}
