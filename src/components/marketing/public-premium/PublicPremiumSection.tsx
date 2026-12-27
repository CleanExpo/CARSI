import type { ReactNode } from 'react';

import {
  LANDING_DISPLAY_H2_CLASS,
  LANDING_EYEBROW_CLASS,
  LANDING_LEAD_CLASS,
  PUBLIC_PREMIUM_CONTENT_CLASS,
} from '@/components/landing/public-shell-width';

export function PublicPremiumSection({
  eyebrow,
  title,
  lead,
  children,
  className = 'border-t border-slate-200/70 bg-white py-16 md:py-24',
  innerClassName = '',
  id,
}: {
  eyebrow?: string;
  title?: string;
  lead?: string;
  children: ReactNode;
  className?: string;
  innerClassName?: string;
  id?: string;
}) {
  return (
    <section id={id} className={className}>
      <div className={`${PUBLIC_PREMIUM_CONTENT_CLASS} ${innerClassName}`}>
        {eyebrow ? <p className={LANDING_EYEBROW_CLASS}>{eyebrow}</p> : null}
        {title ? <h2 className={`mt-3 ${LANDING_DISPLAY_H2_CLASS}`}>{title}</h2> : null}
        {lead ? <p className={`mt-4 max-w-2xl ${LANDING_LEAD_CLASS}`}>{lead}</p> : null}
        {children}
      </div>
    </section>
  );
}