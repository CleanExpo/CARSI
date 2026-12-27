import { notFound } from 'next/navigation';

import { CredentialVerificationPageContent } from '@/components/lms/CredentialVerificationPageContent';
import { getCourseSlugForEnrollment } from '@/lib/server/course-reviews';
import { getPublicCredentialJson } from '@/lib/server/credential-public';
import { getCecSubmissionSummaryForEnrollment } from '@/lib/server/iicrc-cec-submission';
import { getServerOrigin } from '@/lib/server/request-origin';

export const dynamic = 'force-dynamic';

export default async function DashboardCredentialPage({
  params,
  searchParams,
}: {
  params: Promise<{ credentialId: string }>;
  searchParams: Promise<{ completed?: string; course?: string }>;
}) {
  const { credentialId } = await params;
  const query = await searchParams;
  const origin = await getServerOrigin();
  const credential = await getPublicCredentialJson(credentialId, origin);
  if (!credential) notFound();

  // Course slug powers "Back to course" on the learner credential view (enrolment or `?course=`).
  const courseSlug =
    (await getCourseSlugForEnrollment(credentialId)) ??
    (typeof query.course === 'string' && query.course.trim() ? query.course.trim() : null);

  const cecSubmission = await getCecSubmissionSummaryForEnrollment(credentialId);

  return (
    <main className="mx-auto w-full max-w-7xl px-4 pb-12">
      <CredentialVerificationPageContent
        credential={credential}
        credentialId={credentialId}
        justCompleted={query.completed === '1'}
        courseSlug={courseSlug}
        cecSubmissionStatus={cecSubmission?.status ?? null}
        cecSubmittedAt={cecSubmission?.sent_at ?? null}
      />
    </main>
  );
}

export async function generateMetadata({ params }: { params: Promise<{ credentialId: string }> }) {
  const { credentialId } = await params;
  return {
    title: `Credential Verification — ${credentialId}`,
    description: 'Verify a credential issued by CARSI',
    robots: 'index, follow',
  };
}
