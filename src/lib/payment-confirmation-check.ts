import { getCheckoutSession } from '@/lib/api/stripe';
import {
  classifyCheckoutLookupError,
  classifyCheckoutSession,
  normaliseSessionId,
  type CheckoutSessionLike,
  type PaymentCheckState,
} from '@/lib/payment-confirmation';

/** Long enough for a normal Stripe round trip, short enough that a stalled check gives the buyer a page. */
export const PAYMENT_CHECK_TIMEOUT_MS = 8_000;

export type PaymentCheck<S extends CheckoutSessionLike = CheckoutSessionLike> = {
  state: PaymentCheckState;
  /** Present when Stripe returned the session (any state but 'missing' and 'unavailable'). */
  session?: S;
};

const TIMED_OUT = Symbol('timed-out');

/**
 * Ask Stripe about a Checkout Session and decide what the success page may say.
 *
 * `belongsHere` binds the session to the page's product: a paid session for another
 * product reads as 'not_found', so one product's receipt cannot confirm another.
 */
export async function checkCheckoutPayment<S extends CheckoutSessionLike = CheckoutSessionLike>(
  /** Straight from the query string: a string, a repeated value (array) or nothing. */
  sessionId: unknown,
  options: {
    belongsHere?: (session: S) => boolean;
    timeoutMs?: number;
    retrieve?: (id: string) => Promise<S>;
  } = {},
): Promise<PaymentCheck<S>> {
  const id = normaliseSessionId(sessionId);
  if (!id) return { state: 'missing' };
  if (!process.env.STRIPE_SECRET_KEY?.trim()) return { state: 'unavailable' };

  const retrieve =
    options.retrieve ?? ((sid: string) => getCheckoutSession(sid) as unknown as Promise<S>);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      retrieve(id),
      new Promise<typeof TIMED_OUT>((resolve) => {
        timer = setTimeout(() => resolve(TIMED_OUT), options.timeoutMs ?? PAYMENT_CHECK_TIMEOUT_MS);
      }),
    ]);
    if (result === TIMED_OUT) return { state: 'unavailable' };
    if (options.belongsHere && !options.belongsHere(result)) {
      return { state: 'not_found', session: result };
    }
    return { state: classifyCheckoutSession(result), session: result };
  } catch (error) {
    return { state: classifyCheckoutLookupError(error) };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
