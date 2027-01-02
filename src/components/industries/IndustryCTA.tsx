import { HomeFinalCtaSection } from '@/components/landing/HomeFinalCtaSection';

interface IndustryCTAProps {
  title: string;
  subtitle: string;
  price: string;
  description: string;
  ctaText: string;
  ctaHref?: string;
  secondaryHref?: string;
  secondaryText?: string;
  accentColor: string;
}

export function IndustryCTA({
  title,
  price,
  description,
  ctaText,
  ctaHref = '/pricing',
  secondaryHref = '/courses',
  secondaryText = 'Browse all courses',
}: IndustryCTAProps) {
  return (
    <HomeFinalCtaSection
      scene="team"
      title={price.startsWith('$') ? `${title}, ${price}` : `${title} ${price}`}
      body={description}
      primary={{ label: ctaText, href: ctaHref }}
      secondary={{ label: secondaryText, href: secondaryHref }}
    />
  );
}
