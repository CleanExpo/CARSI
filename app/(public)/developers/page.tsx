import type { Metadata } from 'next';

export { default } from '../mcp-server/page';

export const metadata: Metadata = {
  title: 'CARSI catalogue for assistants',
  description:
    'How an assistant reads the public CARSI catalogue: courses, prices, enrolment links and frequently asked questions. Read-only. No login. No learner data.',
  alternates: { canonical: '/developers' },
};
