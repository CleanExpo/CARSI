import Link from 'next/link';

import { BUTTON_BLUE } from '@/components/marketing/buttons';
import { CommunityHubShell } from '@/components/marketing/hub/CommunityHubShell';
import { PhotoSplit } from '@/components/marketing/page/PagePhoto';
import { PANEL_TITLE } from '@/components/marketing/page/PageSection';

// GP-734: this page used to fetch an ideas API that has no backing route in this app, so it
// sat on a loading message while the API client retried a failing request. Until course-idea voting is
// built and has real data, say so plainly instead of waiting on an endpoint that does not exist.
export default function CourseIdeasPage() {
  return (
    <CommunityHubShell
      current="/ideas"
      scene="crew-plan"
      inset="supervisor"
      title="Community ideas"
      description="Course idea voting is not open yet. Until it is, tell us which courses you would like CARSI to build."
    >
      <PhotoSplit scene="presenter">
        <h2 className={`max-w-xl md:text-4xl ${PANEL_TITLE}`}>Which course is missing?</h2>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600 md:text-lg">
          Voting on course ideas is not available yet. To suggest a course, email{' '}
          <a
            href="mailto:support@carsi.com.au"
            className="font-semibold text-[#146fc2] underline underline-offset-4"
          >
            support@carsi.com.au
          </a>
          . Tell us the job it is for and who on your crew would take it.
        </p>
        <Link href="/contact" className={`mt-7 ${BUTTON_BLUE}`}>
          Suggest a course
        </Link>
      </PhotoSplit>
    </CommunityHubShell>
  );
}
