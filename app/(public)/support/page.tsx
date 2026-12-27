import type { Metadata } from 'next';

import { MarketingPageShell } from '@/components/marketing/MarketingPageShell';
import { SupportHubContent } from '@/components/marketing/SupportHubContent';

export const metadata: Metadata = {
  title: 'Support | CARSI Learning',
  description:
    'How to get help with a CARSI course, your account, a credential, an invoice or a refund.',
};

const LAST_UPDATED = '18 August 2026';

export default function SupportPage() {
  return (
    <MarketingPageShell id="main-content" className="!pb-0">
      <SupportHubContent updated={LAST_UPDATED} />
    </MarketingPageShell>
  );
}
