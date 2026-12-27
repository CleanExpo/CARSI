import {
  BadgeCheck,
  BookOpen,
  CreditCard,
  Mail,
  MessageCircle,
  UserCircle,
  Wrench,
} from 'lucide-react';
import Link from 'next/link';

import {
  LANDING_EYEBROW_CLASS,
  LANDING_LEAD_CLASS,
  PUBLIC_SHELL_INNER_CLASS,
} from '@/components/landing/public-shell-width';
import { IICRC_APPROVED_CEC_PROVIDER } from '@/lib/iicrc/approved-wording';
import { marketingLegalH2, marketingLink, marketingTextStrong } from '@/lib/marketing/marketing-ui';

const sectionClass =
  'scroll-mt-28 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_12px_40px_-28px_rgba(15,23,42,0.12)] sm:p-8 dark:border-white/[0.08] dark:bg-[#0a0f18]';

const quickActions = [
  {
    href: 'mailto:support@carsi.com.au',
    label: 'Email support',
    detail: 'support@carsi.com.au · reply within 2 business days',
    icon: Mail,
    external: true,
  },
  {
    href: '/contact',
    label: 'Contact form',
    detail: 'Course, membership or team training enquiries',
    icon: MessageCircle,
    external: false,
  },
  {
    href: '/dashboard/courses',
    label: 'Your courses',
    detail: 'Signed-in learners — check enrolments and catalogue',
    icon: BookOpen,
    external: false,
  },
  {
    href: '/membership',
    label: 'Membership',
    detail: 'Yearly plan, billing and catalogue access',
    icon: CreditCard,
    external: false,
  },
] as const;

const topics = [
  { id: 'contact', label: 'Contact' },
  { id: 'courses', label: 'Courses & progress' },
  { id: 'credentials', label: 'Credentials' },
  { id: 'cec', label: 'CEC & designations' },
  { id: 'billing', label: 'Billing & refunds' },
  { id: 'accounts', label: 'Accounts' },
] as const;

export function SupportHubContent({ updated }: { updated: string }) {
  return (
    <>
      <section className="relative overflow-hidden border-b border-slate-200/70 bg-white dark:border-white/[0.08] dark:bg-[#0a0f18]">
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_75%_60%_at_90%_-10%,rgba(36,144,237,0.14),transparent_55%)]"
          aria-hidden
        />
        <div className={`relative ${PUBLIC_SHELL_INNER_CLASS} py-14 md:py-20`}>
          <p className={LANDING_EYEBROW_CLASS}>Help centre</p>
          <h1 className="mt-3 max-w-3xl font-[family-name:var(--font-display)] text-[2.2rem] leading-[1.08] font-semibold tracking-[-0.02em] text-slate-950 md:text-[3rem] dark:text-white">
            Support that keeps you learning
          </h1>
          <p className={`mt-5 max-w-2xl text-pretty ${LANDING_LEAD_CLASS}`}>
            Answers for course access, credentials, billing and accounts — plus direct ways to reach
            our team on Australian Eastern time.
          </p>
          <p className="mt-4 text-sm text-slate-500 dark:text-white/50">Last updated: {updated}</p>
        </div>
      </section>

      <div className={PUBLIC_SHELL_INNER_CLASS}>
        <section className="-mt-8 mb-14 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {quickActions.map((action) => {
            const Icon = action.icon;
            const className =
              'group flex h-full flex-col rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-[#2490ed]/35 hover:shadow-[0_20px_48px_-28px_rgba(36,144,237,0.25)] dark:border-white/[0.08] dark:bg-[#0d1524]';
            const inner = (
              <>
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#eef7ff] text-[#146fc2] dark:bg-[#2490ed]/15 dark:text-[#8fd0ff]">
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                <p className="mt-4 text-[15px] font-semibold text-slate-950 dark:text-white">
                  {action.label}
                </p>
                <p className="mt-1.5 text-[13px] leading-relaxed text-slate-500 dark:text-white/55">
                  {action.detail}
                </p>
              </>
            );
            return action.external ? (
              <a key={action.href} href={action.href} className={className}>
                {inner}
              </a>
            ) : (
              <Link key={action.href} href={action.href} className={className}>
                {inner}
              </Link>
            );
          })}
        </section>

        <div className="grid gap-10 pb-16 lg:grid-cols-[minmax(0,220px)_minmax(0,1fr)] lg:gap-14">
          <nav className="lg:sticky lg:top-24 lg:self-start" aria-label="Support topics">
            <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase dark:text-white/45">
              On this page
            </p>
            <ul className="mt-3 space-y-1">
              {topics.map((t) => (
                <li key={t.id}>
                  <a
                    href={`#${t.id}`}
                    className="block rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-[#146fc2] dark:text-white/70 dark:hover:bg-white/[0.06] dark:hover:text-[#8fd0ff]"
                  >
                    {t.label}
                  </a>
                </li>
              ))}
            </ul>
            <div className="mt-8 hidden rounded-xl border border-slate-200/90 bg-slate-50/80 p-4 text-xs leading-relaxed text-slate-600 lg:block dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-white/55">
              <Wrench className="mb-2 h-4 w-4 text-[#146fc2]" aria-hidden />
              Margot, our online assistant, can answer common questions from the chat bubble at the
              bottom-right of any page.
            </div>
          </nav>

          <div className="space-y-6">
            <section id="contact" className={sectionClass}>
              <div className="mb-4 flex items-center gap-2 text-[#146fc2]">
                <Mail className="h-5 w-5" aria-hidden />
                <h2 className={marketingLegalH2}>Contact us</h2>
              </div>
              <p className="text-[15px] leading-relaxed text-slate-600 dark:text-white/70">
                Email <span className={marketingTextStrong}>support@carsi.com.au</span> and we will
                reply within 2 business days. CARSI operates on Australian Eastern time.
              </p>
              <p className="mt-4 text-[15px] leading-relaxed text-slate-600 dark:text-white/70">
                You can also use the{' '}
                <Link href="/contact" className={marketingLink}>
                  contact form
                </Link>
                , or ask Margot, our online assistant, at the bottom-right of any page.
              </p>
            </section>

            <section id="courses" className={sectionClass}>
              <div className="mb-4 flex items-center gap-2 text-[#146fc2]">
                <BookOpen className="h-5 w-5" aria-hidden />
                <h2 className={marketingLegalH2}>Course access and progress</h2>
              </div>
              <ul className="list-disc space-y-3 pl-6 text-[15px] leading-relaxed text-slate-600 dark:text-white/70">
                <li>
                  A course you bought is not showing: sign in and check{' '}
                  <Link href="/dashboard/courses" className={marketingLink}>
                    your courses
                  </Link>
                  . Purchases attach to the email used at checkout, so a second email address is the
                  usual cause.
                </li>
                <li>
                  Progress did not save: progress records when a lesson is marked complete. Re-open
                  the lesson and complete it again; tell us if it still does not stick.
                </li>
                <li>
                  Video will not play: try another browser or network first, as most playback
                  problems are local. If it persists, send us the course and lesson name.
                </li>
              </ul>
            </section>

            <section id="credentials" className={sectionClass}>
              <div className="mb-4 flex items-center gap-2 text-[#146fc2]">
                <BadgeCheck className="h-5 w-5" aria-hidden />
                <h2 className={marketingLegalH2}>Credentials</h2>
              </div>
              <ul className="list-disc space-y-3 pl-6 text-[15px] leading-relaxed text-slate-600 dark:text-white/70">
                <li>
                  Every completed course issues a CARSI credential with a public verification page
                  at
                  <span className={marketingTextStrong}> /verify/credential/&#123;id&#125;</span>,
                  which anyone can open without signing in.
                </li>
                <li>
                  An employer or client can verify a credential from that link alone — they do not
                  need a CARSI account.
                </li>
                <li>
                  Name spelled incorrectly on a credential: email us and we will reissue it. Send
                  the correct spelling exactly as it should appear.
                </li>
              </ul>
            </section>

            <section id="cec" className={sectionClass}>
              <h2 className={marketingLegalH2}>Continuing education credits</h2>
              <p className="text-[15px] leading-relaxed text-slate-600 dark:text-white/70">
                CARSI is an {IICRC_APPROVED_CEC_PROVIDER} and issues its own CARSI Southern
                Hemisphere Restoration Designations. IICRC certification is obtained through a
                school approved by the IICRC, by sitting its examination — not from CARSI.
              </p>
              <p className="mt-4 text-[15px] leading-relaxed text-slate-600 dark:text-white/70">
                Continuing education credits apply only to courses the IICRC has individually
                approved. If you are taking a course specifically to maintain a certification you
                already hold, email us before you enrol and we will confirm the current position for
                that course.
              </p>
            </section>

            <section id="billing" className={sectionClass}>
              <div className="mb-4 flex items-center gap-2 text-[#146fc2]">
                <CreditCard className="h-5 w-5" aria-hidden />
                <h2 className={marketingLegalH2}>Billing, invoices and refunds</h2>
              </div>
              <ul className="list-disc space-y-3 pl-6 text-[15px] leading-relaxed text-slate-600 dark:text-white/70">
                <li>
                  Email us for a tax invoice, including one addressed to a company name, and we will
                  send it to you.
                </li>
                <li>
                  Refunds are covered by our{' '}
                  <Link href="/refund-policy" className={marketingLink}>
                    Refund Policy
                  </Link>
                  . Those terms sit alongside the Australian Consumer Law guarantees that apply to
                  every course purchase, whether or not a membership is active.
                </li>
                <li>
                  Yearly membership billing: open{' '}
                  <Link href="/membership" className={marketingLink}>
                    membership
                  </Link>{' '}
                  or sign in and choose Membership &amp; billing in your dashboard.
                </li>
                <li>
                  Buying for a team: contact us for seat pricing rather than buying courses one at a
                  time, so the training records stay together.
                </li>
              </ul>
            </section>

            <section id="accounts" className={sectionClass}>
              <div className="mb-4 flex items-center gap-2 text-[#146fc2]">
                <UserCircle className="h-5 w-5" aria-hidden />
                <h2 className={marketingLegalH2}>Accounts</h2>
              </div>
              <ul className="list-disc space-y-3 pl-6 text-[15px] leading-relaxed text-slate-600 dark:text-white/70">
                <li>Forgotten password: use the reset link on the sign-in page.</li>
                <li>
                  Changing the email on an account: email us from the current address so we can
                  confirm it is you.
                </li>
                <li>
                  Closing an account or requesting your data: see the{' '}
                  <Link href="/privacy" className={marketingLink}>
                    Privacy Policy
                  </Link>
                  .
                </li>
              </ul>
            </section>
          </div>
        </div>
      </div>
    </>
  );
}
