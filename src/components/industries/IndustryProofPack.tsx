import Link from 'next/link';

import { BUTTON_BLUE } from '@/components/marketing/buttons';
import { PageSection, SectionHead } from '@/components/marketing/page/PageSection';
import { facilityManagementProofPackHref } from '@/lib/marketing/industry-track2';

/** How a manager gets an employer training record without inventing a public dump. */
export function IndustryProofPack() {
  return (
    <PageSection>
      <div className="grid gap-8 lg:grid-cols-2 lg:gap-20">
        <SectionHead title="Training records you can show a site" size="md" />
        <div className="text-base leading-relaxed text-slate-600 md:text-lg">
          <p>
            After a learner passes, they can download or share a training record from their
            credentials page. IICRC CEC hours appear only for courses the IICRC has approved.
          </p>
          <p className="mt-4">
            A manager cannot create a record for a crew that has not enrolled. Sign in as the
            learner, or ask them to share the record.
          </p>
          <Link href={facilityManagementProofPackHref} className={`mt-8 ${BUTTON_BLUE}`}>
            Open learner credentials
          </Link>
        </div>
      </div>
    </PageSection>
  );
}
