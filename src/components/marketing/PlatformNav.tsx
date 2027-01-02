import { SectionNav } from '@/components/marketing/page/SectionNav';
import { ROLE_GUIDES_HUB_PATH } from '@/lib/marketing/role-guides-path';

export const PLATFORM_NAV = [
  { href: '/restoration-training-cost-australia', label: 'Training costs' },
  { href: '/ccw-training', label: 'Business Coaching' },
  { href: '/workshops/carpet-cleaning', label: 'CARSI Workshop' },
  { href: '/start-carpet-cleaning-business', label: 'Start Smart' },
  { href: '/authority', label: 'Authority Hub' },
  { href: ROLE_GUIDES_HUB_PATH, label: 'Role guides' },
  { href: '/testimonials', label: 'Testimonials' },
  { href: '/podcast', label: 'Podcast' },
] as const;

export function PlatformNav({ current }: { current: string }) {
  return <SectionNav items={PLATFORM_NAV} current={current} label="CARSI platform" />;
}
