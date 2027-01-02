import type { Metadata } from 'next';
import Link from 'next/link';

import { BUTTON_BLUE, BUTTON_OUTLINE } from '@/components/marketing/buttons';
import { PhotoSection } from '@/components/marketing/page/PagePhoto';
import { PageSection, SectionHead } from '@/components/marketing/page/PageSection';
import {
  PlatformContextualNext,
  PlatformPageHeroFromSurface,
} from '@/components/marketing/platform/PlatformPagePattern';
import { HomeFinalCtaSection } from '@/components/landing/HomeFinalCtaSection';
import {
  TestimonialCard,
  type Testimonial,
} from '@/components/marketing/testimonials/TestimonialCard';
import { socialProfileUrl } from '@/lib/brand/social-profiles';

export const metadata: Metadata = {
  title: 'Student Testimonials | CARSI — Cleaning and Restoration Training',
  description:
    'Hear from restoration and cleaning professionals across Australia who have trained with CARSI. Real reviews from real technicians earning IICRC CECs online.',
};

const TESTIMONIALS: Testimonial[] = [
  {
    name: 'Shannon Benz',
    company: 'Mould Solutions Group',
    quote:
      "CARSI's mould remediation courses gave my team the IICRC CEC knowledge we needed to tackle complex jobs with confidence. The CEC credit tracking is clear and the content is genuinely practical — not just theory.",
    featured: true,
  },
  {
    name: 'Yasser Mohamed',
    company: 'Black Gold Carpet Cleaning',
    quote:
      "Running my own carpet cleaning business means training has to fit around the job. CARSI's 24/7 online access let me complete carpet cleaning modules between callouts. Worth every dollar.",
  },
  {
    name: 'Klark Brown',
    company: 'Restoration Advisers',
    quote:
      "We've enrolled our entire team through CARSI. The restoration and cleaning topics are comprehensive, the course quality is consistently high, and the platform just works. It's our go-to for keeping technicians current.",
  },
  {
    name: 'Phillip Wolffe',
    company: 'Armour IT Australia',
    quote:
      'I use CARSI for the business management side of our restoration operation. The admin and compliance courses have made a real difference to how we price jobs and manage client communications.',
  },
  {
    name: 'Kayla McGowan',
    company: 'Restoration and Remediation Magazine',
    quote:
      "As someone who covers the restoration industry professionally, I've seen many training providers. CARSI stands out for the depth of their IICRC CEC course content and their genuine commitment to raising industry standards.",
  },
  {
    name: 'Lisa Lavender',
    company: 'RTI Learning',
    quote:
      'CARSI has set a high benchmark for online restoration training in Australia. Their CEC tracking system is transparent, the courses are well-structured, and the support team actually responds.',
  },
  {
    name: 'Joko Mardiono',
    company: 'AeroAir Australia',
    quote:
      "AeroAir technicians deal with complex air quality and biological contamination scenarios. CARSI's courses on biological contaminants and applied structural drying have been invaluable for keeping our team current.",
  },
  {
    name: 'Toby Bredhauer',
    company: 'Carpet Cleaners Warehouse',
    quote:
      'As a supplier to the carpet cleaning industry, I recommend CARSI to every technician I meet. Their practical, science-based approach is exactly what our industry needs to raise its professional standard.',
  },
];

export default function TestimonialsPage() {
  const [featured, ...rest] = TESTIMONIALS;

  return (
    <>
      <PlatformPageHeroFromSurface
        current="/testimonials"
        scene="flood-crew"
        inset="carpet-office"
        stats={[
          { value: '5.0', label: 'Average rating' },
          { value: String(TESTIMONIALS.length), label: 'Verified reviews' },
          { value: '261+', label: 'Professionals trained' },
          { value: 'AU', label: 'Field operators' },
        ]}
      />

      <PhotoSection scene="thermal" side="left">
        <figure>
          <blockquote className="font-[family-name:var(--font-display)] text-[1.9rem] leading-[1.16] font-semibold tracking-[-0.025em] text-slate-950 md:text-[2.5rem]">
            &ldquo;{featured.quote}&rdquo;
          </blockquote>
          <figcaption className="mt-8 text-lg text-slate-600">
            <span className="font-semibold text-slate-950">{featured.name}</span>,{' '}
            {featured.company}
          </figcaption>
        </figure>
      </PhotoSection>

      <PageSection
        tone="soft"
        title="From solo operators to national firms"
        lead="Reviews span carpet cleaning, mould remediation, insurance restoration and industry media."
      >
        <div className="gap-5 space-y-5 md:columns-2 xl:columns-3">
          {rest.map((t) => (
            <TestimonialCard key={t.name} testimonial={t} />
          ))}
        </div>
      </PageSection>

      <PhotoSection scene="crew-plan">
        <SectionHead title="Share your experience" size="md" />
        <p className="mt-5 text-base leading-relaxed text-slate-600 md:text-lg">
          Have you trained with CARSI? We&apos;d love to hear from you.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <Link href="/contact" className={BUTTON_BLUE}>
            Send feedback
          </Link>
          <a
            href={socialProfileUrl('facebook')}
            target="_blank"
            rel="noopener noreferrer"
            className={BUTTON_OUTLINE}
          >
            Review on Facebook
          </a>
          <a
            href={socialProfileUrl('linkedin')}
            target="_blank"
            rel="noopener noreferrer"
            className={BUTTON_OUTLINE}
          >
            Review on LinkedIn
          </a>
        </div>
      </PhotoSection>

      <PlatformContextualNext current="/testimonials" />
      <HomeFinalCtaSection scene="drying-office" />
    </>
  );
}
