'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import * as z from 'zod/v3';

import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { authApi } from '@/lib/api/auth';
import { apiClient, ApiClientError } from '@/lib/api/client';
import { buildCourseCheckoutUrls } from '@/lib/checkout-urls';
import { analyticsConsentCheckoutField } from '@/lib/analytics/consent-client';
import { createMembershipCheckout } from '@/lib/membership-checkout';
import {
  isMembershipCheckoutResume,
  loginPathWithNext,
  MEMBERSHIP_PATH,
  safeNextPath,
} from '@/lib/membership-signup-path';
import { confirmFreeEnrolment } from '@/lib/lms/confirm-free-enrolment';
import { useToast } from '@/hooks/use-toast';
import {
  purchaseSurveyCheckoutFieldFor,
  rememberPurchaseSurveyKey,
} from '@/lib/marketing/purchase-survey-key';

export const formSchema = z
  .object({
    fullName: z.string().min(2, 'Full name must be at least 2 characters'),
    email: z.string().email('Please enter a valid email address'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string(),
    iicrcMemberNumber: z.string().optional(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ['confirmPassword'],
  });

type FormData = z.infer<typeof formSchema>;

export function RegisterForm() {
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      confirmPassword: '',
      iicrcMemberNumber: '',
    },
  });

  async function onSubmit(values: FormData) {
    setIsLoading(true);
    setError(null);

    try {
      // Register via same-origin API route (sets JWT cookies).
      await authApi.register({
        email: values.email,
        password: values.password,
        full_name: values.fullName,
        iicrc_member_number: values.iicrcMemberNumber || undefined,
      });

      const safePath =
        safeNextPath(searchParams.get('next') ?? searchParams.get('redirect')) ?? '/dashboard';

      // Came from "Start membership": open the membership checkout as the account just
      // created (the session cookie is now set). Any failure lands on /subscribe, where the
      // button shows the real reason, rather than stranding the buyer.
      if (isMembershipCheckoutResume(safePath)) {
        try {
          // Same boundary as the /subscribe CTA, so the guest's resumed checkout is the one
          // that fires membership_checkout_started (their first click got a 401 and fired none).
          const checkoutUrl = await createMembershipCheckout();
          if (checkoutUrl) {
            toast({ title: 'Redirecting to checkout…' });
            window.setTimeout(() => {
              window.location.href = checkoutUrl;
            }, 200);
            return;
          }
        } catch {
          // Fall through to /subscribe.
        }
        window.setTimeout(() => {
          window.location.href = MEMBERSHIP_PATH;
        }, 200);
        return;
      }

      // If registration came from a specific course page, immediately start checkout.
      const courseMatch = safePath.match(/^\/courses\/([^/?#]+)/);
      if (courseMatch?.[1]) {
        const slug = decodeURIComponent(courseMatch[1]);
        try {
          const { success_url, cancel_url } = buildCourseCheckoutUrls(window.location.origin, slug);
          // GP-783: a repeat of this purchase sends the same key, so it reuses the first Stripe session.
          const surveyField = purchaseSurveyCheckoutFieldFor(`${slug}:self:1`);
          const checkout = await apiClient.post<{ enrolled?: boolean; checkout_url?: string }>(
            '/api/lms/checkout',
            {
              slug,
              success_url,
              cancel_url,
              customer_email: values.email,
              ...surveyField,
              ...analyticsConsentCheckoutField(),
            }
          );
          const checkoutUrl = checkout.checkout_url;
          if (checkoutUrl) {
            // Only a checkout that reached Stripe keeps its survey key (GP-694).
            rememberPurchaseSurveyKey(surveyField.survey_key);
            toast({ title: 'Redirecting to checkout…' });
            window.setTimeout(() => {
              window.location.href = checkoutUrl;
            }, 200);
            return;
          }
          if (checkout.enrolled) {
            // Checkout only reports that the course is free; the enrolment is written by the
            // confirm call. Without it the learner was told "enrolled" and sent to an empty
            // dashboard (GP-591). On failure, return them to the course page, where they are
            // now signed in and the Enrol button can finish the job.
            let learnUrl: string;
            try {
              learnUrl = await confirmFreeEnrolment(slug);
            } catch {
              const message =
                'Account created, but enrolment did not finish. Press Enrol to try again.';
              setError(message);
              toast({ title: message, variant: 'destructive' });
              window.setTimeout(() => {
                window.location.href = new URL(
                  `/courses/${encodeURIComponent(slug)}`,
                  window.location.origin
                ).href;
              }, 1500);
              return;
            }
            toast({ title: 'You’re enrolled. Opening your first lesson…' });
            window.setTimeout(() => {
              window.location.href = learnUrl;
            }, 200);
            return;
          }
        } catch (checkoutErr) {
          if (checkoutErr instanceof ApiClientError && checkoutErr.status === 503) {
            setError('Account created, but payments need STRIPE_SECRET_KEY.');
            toast({
              title: 'Account created, but payments need STRIPE_SECRET_KEY.',
              variant: 'destructive',
            });
          } else if (checkoutErr instanceof ApiClientError && checkoutErr.status === 404) {
            setError('Checkout service is not configured yet. Please contact support.');
            toast({
              title: 'Checkout service is not configured yet. Please contact support.',
              variant: 'destructive',
            });
          } else {
            setError('Account created, but checkout could not start. Please try Enrol again.');
            toast({
              title: 'Account created, but checkout could not start. Please try Enrol again.',
              variant: 'destructive',
            });
          }
          return;
        }
      }

      toast({ title: 'Account created successfully' });
      window.setTimeout(() => {
        window.location.href = safePath;
      }, 200);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Registration failed';
      const duplicateEmail = message.toLowerCase().includes('already exists');
      const displayMessage = duplicateEmail
        ? 'An account with this email already exists. Sign in or use Forgot password.'
        : message;
      setError(displayMessage);
      toast({
        title: displayMessage,
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <FormField
          control={form.control}
          name="fullName"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Full Name</FormLabel>
              <FormControl>
                <Input placeholder="John Smith" autoComplete="name" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Email</FormLabel>
              <FormControl>
                <Input placeholder="name@example.com" autoComplete="email" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Password</FormLabel>
              <FormControl>
                <PasswordInput autoComplete="new-password" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="confirmPassword"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Confirm Password</FormLabel>
              <FormControl>
                <PasswordInput autoComplete="new-password" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="iicrcMemberNumber"
          render={({ field }) => (
            <FormItem>
              <FormLabel>IICRC Member Number (optional)</FormLabel>
              <FormControl>
                <Input placeholder="e.g. IICRC-12345" {...field} />
              </FormControl>
              <FormDescription className="text-xs text-slate-500">
                Link your IICRC membership to track CECs and display your credentials.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        {error && (
          <p className="text-destructive text-sm" role="alert">
            {error}
            {error.includes('already exists') && (
              <>
                {' '}
                <a
                  href={loginPathWithNext(searchParams.get('next'))}
                  className="underline underline-offset-2"
                >
                  Sign in
                </a>
                {' · '}
                <a href="/forgot-password" className="underline underline-offset-2">
                  Forgot password
                </a>
              </>
            )}
          </p>
        )}
        <button
          type="submit"
          disabled={isLoading}
          className="min-h-12 w-full rounded-lg py-3 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50"
          style={{ background: '#146fc2' }}
        >
          {isLoading ? 'Creating account...' : 'Create account'}
        </button>
      </form>
    </Form>
  );
}
