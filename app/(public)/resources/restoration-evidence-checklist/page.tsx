import type { Metadata } from 'next';
import Link from 'next/link';

import {
  EVIDENCE_LINK_CLASS,
  EvidencePage,
  EvidenceSection,
} from '@/components/resources/EvidencePage';
import {
  BEFORE_YOU_CLOSE,
  EVIDENCE_ARTICLE_PATH,
  EVIDENCE_CHECKLIST_PATH,
  EVIDENCE_CHECKLIST_PDF,
  EVIDENCE_ITEMS,
  EVIDENCE_PUBLISHED_LABEL,
} from '@/lib/resources/evidence-checklist';
import { OG_LOCALE_FIELDS } from '@/lib/seo/locale';

const pageUrl = `https://carsi.com.au${EVIDENCE_CHECKLIST_PATH}`;
const description =
  'A free, voluntary one-page checklist of what a restoration job file should record, on paper or in any software. Written for Australia and New Zealand.';

export const metadata: Metadata = {
  title: 'Minimum Evidence Checklist for a Restoration Job',
  description,
  alternates: { canonical: pageUrl },
  openGraph: {
    title: 'Minimum evidence checklist for a restoration job | CARSI',
    description,
    url: pageUrl,
    siteName: 'CARSI',
    ...OG_LOCALE_FIELDS,
    type: 'article',
  },
};

export default function EvidenceChecklistPage() {
  return (
    <EvidencePage
      eyebrow="Free resource"
      title="Minimum evidence checklist for a restoration job"
      lead="Twelve things a job file should record, so that someone who was never there can follow it. Use it on paper or in any software."
      byline={`Voluntary draft, version 0.1, ${EVIDENCE_PUBLISHED_LABEL}. By Phill McGurk, founder of CARSI.`}
    >
      <p className="max-w-3xl text-base leading-relaxed text-slate-700">
        This is not an Australian Standard, a regulation or an insurer requirement. It does not
        replace the job’s technical standard, safety law or the insurer’s instructions.
      </p>
      <p className="mt-4 max-w-3xl border-l-4 border-[#146fc2] pl-4 text-base leading-relaxed text-slate-800">
        <strong>The one rule:</strong> if something was not checked or not written down at the time,
        write <strong>Not recorded</strong> or <strong>Not inspected</strong>, and why. Never fill
        the gap later from memory or guesswork.
      </p>
      <p className="mt-6">
        <a href={EVIDENCE_CHECKLIST_PDF} className={EVIDENCE_LINK_CLASS} download>
          Download the one-page PDF to print
        </a>
      </p>

      <ol className="mt-8 divide-y divide-slate-200 border-y border-slate-200">
        {EVIDENCE_ITEMS.map((item, index) => (
          <li key={item.title} className="grid gap-2 py-5 md:grid-cols-[3rem_3fr_2fr] md:gap-6">
            <span className="font-mono text-sm text-slate-500">{index + 1}</span>
            <p className="text-base leading-relaxed text-slate-700">
              <strong className="text-slate-900">{item.title}.</strong> {item.record}
            </p>
            <p className="text-base leading-relaxed text-slate-600 italic">{item.question}</p>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-sm text-slate-600">
        The question beside each item is what a stranger reading the file should be able to answer.
      </p>

      <EvidenceSection heading="Before the file leaves your hands">
        <ul className="list-disc space-y-2 pl-5">
          {BEFORE_YOU_CLOSE.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </EvidenceSection>

      <EvidenceSection heading="Privacy and safety pointers">
        <p>General information, not legal advice.</p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            Photos can hold personal information. Tell people what you are recording and why, and
            keep other people, documents and screens out of frame where you can.
          </li>
          <li>
            In Australia, part 5.3 of the model asbestos Code of Practice covers finding asbestos
            before demolition or refurbishment. Check your own state or territory’s rules. Victoria
            has its own.
          </li>
          <li>
            In New Zealand, work under the Health and Safety at Work Act 2015 and WorkSafe New
            Zealand’s asbestos guidance instead, including the Health and Safety at Work (Asbestos)
            Regulations 2016. The Privacy Act 2020 covers personal information.
          </li>
        </ul>
      </EvidenceSection>

      <EvidenceSection heading="Where this comes from">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            Items 1, 6, 7 and 11 borrow from the scope, method and assumptions that the Insurance
            Council of Australia’s{' '}
            <a
              className={EVIDENCE_LINK_CLASS}
              href="https://insurancecouncil.com.au/wp-content/uploads/2026/11/Use-of-Expert-Reports-Industry-Standard-October-2026.pdf"
            >
              Use of Expert Reports Industry Standard
            </a>{' '}
            (October 2026) expects of formal expert reports. That document does not apply to routine
            restoration records.
          </li>
          <li>
            Safety:{' '}
            <a
              className={EVIDENCE_LINK_CLASS}
              href="https://www.safeworkaustralia.gov.au/sites/default/files/2026-11/mcop_how_to_manage_and_control_asbestos_in_the_workplace.pdf"
            >
              Safe Work Australia, How to manage and control asbestos in the workplace
            </a>{' '}
            (November 2026).
          </li>
          <li>
            Privacy:{' '}
            <a
              className={EVIDENCE_LINK_CLASS}
              href="https://www.oaic.gov.au/privacy/privacy-guidance-for-organisations-and-government-agencies/handling-personal-information/posting-photos-and-videos"
            >
              OAIC, Posting photos and videos
            </a>
            .
          </li>
          <li>
            The rest is trade practice, put forward for comment. For drying goals and procedures,
            use your own licensed copy of the current standard for the work.
          </li>
        </ul>
      </EvidenceSection>

      <EvidenceSection heading="Tell us where it is wrong">
        <p>
          Email{' '}
          <a className={EVIDENCE_LINK_CLASS} href="mailto:support@carsi.com.au">
            support@carsi.com.au
          </a>
          . The reasons behind the checklist are in{' '}
          <Link className={EVIDENCE_LINK_CLASS} href={EVIDENCE_ARTICLE_PATH}>
            The record nobody calls a report
          </Link>
          .
        </p>
        <p>
          <strong>Interests declared:</strong> Phill McGurk runs CARSI (restoration training) and
          RestoreAssist (restoration reporting software). You need neither to use this page.
        </p>
      </EvidenceSection>
    </EvidencePage>
  );
}
