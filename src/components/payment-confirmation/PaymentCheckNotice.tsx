import Link from 'next/link';

import {
  PAYMENT_HELP_PATH,
  PAYMENT_SUPPORT_EMAIL,
  paymentNoticeCopy,
  type PaymentCheckState,
} from '@/lib/payment-confirmation';

/**
 * What a post-checkout page shows when the server has not confirmed the payment
 * (UNI-4231). Neutral wording, never "not paid", and two ways to get help. Each page keeps
 * its own shell and passes its own text styles.
 */
export function PaymentCheckNotice({
  state,
  headingClassName = 'text-2xl font-semibold',
  bodyClassName = 'mt-3 text-sm leading-relaxed',
  linkClassName = 'font-semibold underline underline-offset-2',
}: {
  state: Exclude<PaymentCheckState, 'confirmed'>;
  headingClassName?: string;
  bodyClassName?: string;
  linkClassName?: string;
}) {
  const copy = paymentNoticeCopy(state);
  return (
    <div data-payment-check={state}>
      <h1 className={headingClassName}>{copy.heading}</h1>
      <p className={bodyClassName}>{copy.body}</p>
      <p className={bodyClassName}>
        <a href={`mailto:${PAYMENT_SUPPORT_EMAIL}`} className={linkClassName}>
          Email {PAYMENT_SUPPORT_EMAIL}
        </a>{' '}
        or{' '}
        <Link href={PAYMENT_HELP_PATH} className={linkClassName}>
          contact us
        </Link>
        .
      </p>
    </div>
  );
}
