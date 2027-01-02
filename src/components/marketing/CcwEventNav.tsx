import { SectionNav } from '@/components/marketing/page/SectionNav';

export const CCW_EVENT_NAV = [
  { href: '/events/ccw-roadshow', label: 'CARSI Roadshow' },
  { href: '/ccw-melbourne', label: 'Melbourne' },
  { href: '/ccw-sydney', label: 'Sydney' },
  { href: '/ccw-brisbane', label: 'Brisbane' },
  { href: '/workshops/carpet-cleaning#materials', label: 'Materials' },
] as const;

export function CcwEventNav({ current }: { current: string }) {
  return <SectionNav items={CCW_EVENT_NAV} current={current} label="CCW events" />;
}
