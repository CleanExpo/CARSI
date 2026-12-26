import type { Metadata } from 'next';

import { OG_IMAGES } from '@/lib/seo/og-image';
import { OG_LOCALE_FIELDS } from '@/lib/seo/locale';

export const metadata: Metadata = {
  title: 'Yearly membership',
  description: 'Redirecting to the CARSI yearly membership page.',
  alternates: { canonical: 'https://carsi.com.au/membership' },
  robots: { index: false, follow: true },
  openGraph: {
    ...OG_LOCALE_FIELDS,
    images: OG_IMAGES,
    title: 'Yearly membership | CARSI',
    type: 'website',
    url: 'https://carsi.com.au/membership',
  },
};

export default function SubscribeLayout({ children }: { children: React.ReactNode }) {
  return children;
}
