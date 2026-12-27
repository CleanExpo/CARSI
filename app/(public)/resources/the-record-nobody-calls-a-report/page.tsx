import type { Metadata } from 'next';
import Link from 'next/link';

import {
  EVIDENCE_LINK_CLASS,
  EvidencePage,
  EvidenceSection,
} from '@/components/resources/EvidencePage';
import { ArticleSchema } from '@/components/seo';
import {
  EVIDENCE_ARTICLE_PATH,
  EVIDENCE_CHECKLIST_PATH,
  EVIDENCE_PUBLISHED_LABEL,
  EVIDENCE_PUBLISHED_ON,
} from '@/lib/resources/evidence-checklist';
import { OG_LOCALE_FIELDS } from '@/lib/seo/locale';

const pageUrl = `https://carsi.com.au${EVIDENCE_ARTICLE_PATH}`;
const title = 'The record nobody calls a report';
const description =
  'Phill McGurk on why routine drying logs and site notes matter in home insurance claims, and what a proposed insurance Code leaves out.';

export const metadata: Metadata = {
  title: 'The Record Nobody Calls a Report',
  description,
  alternates: { canonical: pageUrl },
  openGraph: {
    title: `${title} | CARSI`,
    description,
    url: pageUrl,
    siteName: 'CARSI',
    ...OG_LOCALE_FIELDS,
    type: 'article',
    publishedTime: EVIDENCE_PUBLISHED_ON,
  },
};

export default function RecordNobodyCallsAReportPage() {
  return (
    <>
      <ArticleSchema
        headline={title}
        authorName="Phill McGurk"
        datePublished={EVIDENCE_PUBLISHED_ON}
        url={pageUrl}
        description={description}
      />
      <EvidencePage
        eyebrow="Opinion"
        title={title}
        lead="A drying log is not an expert report. It can still influence what gets paid."
        byline={`By Phill McGurk, founder of CARSI. ${EVIDENCE_PUBLISHED_LABEL}.`}
      >
        <div className="max-w-3xl space-y-4 text-base leading-relaxed text-slate-700">
          <p>
            Think about an ordinary water job. A technician takes readings on Monday, moves two air
            movers on Wednesday and writes “dry” on Friday. Nobody calls that an expert report. But
            when somebody later asks whether the wall had to come out, or why the equipment stayed
            five days, that log may be the only evidence there is.
          </p>
          <p>
            Australia is now deciding what insurers must promise their customers. The Insurance
            Council of Australia has asked ASIC to approve a new General Insurance Code of Practice.{' '}
            <a
              className={EVIDENCE_LINK_CLASS}
              href="https://www.asic.gov.au/regulatory-resources/find-a-document/consultations/cs-70-insurance-council-of-australia-s-proposed-general-insurance-code-of-practice"
            >
              ASIC’s consultation, CS 70
            </a>
            , closed on 23 December 2026. When this was written, ASIC had not announced a decision.
          </p>
        </div>

        <EvidenceSection heading="What the draft does well">
          <p>
            The proposed Code comes with a separate{' '}
            <a
              className={EVIDENCE_LINK_CLASS}
              href="https://insurancecouncil.com.au/wp-content/uploads/2026/11/Use-of-Expert-Reports-Industry-Standard-October-2026.pdf"
            >
              industry standard on expert reports
            </a>
            . Where it applies, a report will set out its scope and boundaries and its method, and
            its assumptions where they are relevant. That is a real improvement for customers.
          </p>
          <p>
            The{' '}
            <a
              className={EVIDENCE_LINK_CLASS}
              href="https://insurancecouncil.com.au/wp-content/uploads/2026/10/Proposed-General-Insurance-Code-of-Practice.pdf"
            >
              proposed Code
            </a>{' '}
            also says the insurer is responsible for the quality of work where it selected and
            directly authorised the repairer (paragraph 87).
          </p>
        </EvidenceSection>

        <EvidenceSection heading="Where our work falls through">
          <p>
            The expert report standard is about opinions on the likely cause of the loss. It leaves
            out routine reports. Unless the customer is told otherwise, it also leaves out the
            insurer’s own repairers.
          </p>
          <p>
            So the moisture log, the site note and the scope written by the restorer on the
            insurer’s panel can fall outside those rules, even when they influence a decision. Those
            are the records I would want to be able to trust.
          </p>
          <p>
            I raised this in a submission to ASIC on 22 December. ASIC has acknowledged receiving
            it. That is all an acknowledgement means: it is not agreement.
          </p>
          <p>
            I am not the first to raise restoration quality. In the earlier public consultation,
            Restoration Industry Australasia argued that the quality promise needed technical
            content behind it. Claims Hero, a consumer advocate, wanted expert report rules to reach
            restorers. One policyholder argued that restorers who assess and measure should be
            treated as experts. The Association of Insurance Building and Engineering Consultants
            was reported as supporting the opposite: keep restorers outside that definition. The{' '}
            <a className={EVIDENCE_LINK_CLASS} href="https://insurancecouncil.com.au/?p=8169">
              published submissions
            </a>{' '}
            are worth reading, including the ones you disagree with.
          </p>
        </EvidenceSection>

        <EvidenceSection heading="What I think is fair">
          <p>
            Not a specialist report for every visit. That would slow urgent work and cost everyone
            money.
          </p>
          <p>
            A short minimum, tied to how the record is used. If a routine record is going to affect
            what is accepted, refused or paid for, it should say:
          </p>
          <ul className="list-disc space-y-2 pl-5">
            <li>who inspected, and when</li>
            <li>what they could and could not get to</li>
            <li>what they measured, with what, and where</li>
            <li>what is still unknown.</li>
          </ul>
          <p>
            “The surface read dry” and “the wall is dry” are different statements. If the cavity was
            never opened, the record should say so. That protects the customer. It also protects the
            technician who gets the phone call eight months later.
          </p>
        </EvidenceSection>

        <EvidenceSection heading="You do not have to wait for ASIC">
          <p>
            Take one finished job. Remove everything that could identify the customer: names,
            addresses, claim numbers and photos of people or paperwork. Hand it to someone who was
            not there and ask three questions. What was wet? How do you know? What was never
            checked?
          </p>
          <p>If they have to ring the technician, the file has a gap.</p>
          <p>
            We have put together a{' '}
            <Link className={EVIDENCE_LINK_CLASS} href={EVIDENCE_CHECKLIST_PATH}>
              free one-page checklist
            </Link>{' '}
            to help. It works on paper or in any software, and it does not need either of my
            businesses. It is a draft, it is voluntary, and I would like to hear where it is wrong.
          </p>
          <p>
            <strong>My interests:</strong> I own CARSI, which sells restoration training, and
            RestoreAssist, which sells reporting software. Better record-keeping is good for both.
            Judge the argument with that in mind.
          </p>
          <p className="text-sm text-slate-600">
            General information about a public consultation. It is not legal, insurance or claims
            advice. New Zealand insurers work under a different document, the{' '}
            <a
              className={EVIDENCE_LINK_CLASS}
              href="https://www.icnz.org.nz/individuals/your-rights/"
            >
              Fair Insurance Code 2020
            </a>
            .
          </p>
        </EvidenceSection>
      </EvidencePage>
    </>
  );
}
