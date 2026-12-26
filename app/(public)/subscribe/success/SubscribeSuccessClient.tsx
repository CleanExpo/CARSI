'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';

type ConfettiPiece = {
  left: number;
  color: string;
  rotate: number;
  duration: number;
  delay: number;
  fall: number;
};

function makeConfetti(viewportHeight: number): ConfettiPiece[] {
  return Array.from({ length: 50 }, (_, i) => ({
    left: Math.random() * 100,
    color: ['#00F5FF', '#00FF88', '#FFB800', '#FF00FF'][i % 4],
    rotate: Math.random() * 360,
    duration: 2 + Math.random() * 2,
    delay: Math.random() * 0.5,
    fall: viewportHeight + 20,
  }));
}

/**
 * The welcome screen. Rendered by page.tsx only after the server has confirmed a paid
 * subscription checkout with Stripe (UNI-4231).
 */
export function SubscribeSuccessClient({
  sessionId,
  trialStart = false,
}: {
  sessionId: string;
  trialStart?: boolean;
}) {
  // The confetti exists only in the browser, after mount: this screen is server rendered,
  // where `window` does not exist, and random pieces made during render would not match
  // between server and client (hydration).
  const [confetti, setConfetti] = useState<ConfettiPiece[] | null>(null);
  const showConfetti = confetti !== null;

  useEffect(() => {
    const start = setTimeout(() => setConfetti(makeConfetti(window.innerHeight)), 0);
    // Hide confetti after animation
    const stop = setTimeout(() => setConfetti(null), 3000);
    return () => {
      clearTimeout(start);
      clearTimeout(stop);
    };
  }, []);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#050505] px-4 py-16 text-white">
      {/* Success confetti effect */}
      {showConfetti && (
        <div className="pointer-events-none fixed inset-0 overflow-hidden">
          {confetti?.map((piece, i) => (
            <motion.div
              key={i}
              className="absolute h-3 w-3 rounded-full"
              style={{
                left: `${piece.left}%`,
                background: piece.color,
              }}
              initial={{ y: -20, opacity: 1 }}
              animate={{
                y: piece.fall,
                opacity: 0,
                rotate: piece.rotate,
              }}
              transition={{
                duration: piece.duration,
                delay: piece.delay,
                ease: 'easeOut',
              }}
            />
          ))}
        </div>
      )}

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.4, 0, 0.2, 1] }}
        className="flex w-full max-w-lg flex-col items-center gap-8 text-center"
      >
        {/* Success icon */}
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ delay: 0.2, type: 'spring', stiffness: 200 }}
          className="flex h-24 w-24 items-center justify-center rounded-full border border-[#00FF88]/30 bg-[#00FF88]/10"
        >
          <svg
            className="h-12 w-12 text-[#00FF88]"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        </motion.div>

        {/* Heading */}
        <div>
          <h1 className="font-mono text-3xl font-bold text-white">
            {trialStart ? 'Your trial has started' : 'Welcome to CARSI Pro!'}
          </h1>
          <p className="mt-3 text-white/60">
            {trialStart
              ? 'You can enrol in published courses during your free trial. Stripe will show the date of your first yearly charge in your confirmation email and billing portal.'
              : 'Your yearly membership is active. Enrol in each course you want to take — membership covers access, one enrol action per course.'}
          </p>
        </div>

        {/* What's next */}
        <div className="w-full rounded-sm border border-white/[0.06] bg-white/[0.02] p-6">
          <h2 className="mb-4 font-mono text-sm font-semibold text-white/80">What&apos;s next</h2>
          <ol className="list-none space-y-3 text-left text-sm text-white/60">
            <li className="flex items-start gap-3">
              <span className="mt-0.5 font-mono tabular-nums text-[#00F5FF]">1.</span>
              <span>
                Open the course catalogue and pick your first course — your subscription unlocks the
                full library.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="mt-0.5 font-mono tabular-nums text-[#00F5FF]">2.</span>
              <span>Start a lesson. Courses the IICRC has approved record CEC hours toward your renewal when you complete them.</span>
            </li>
            <li className="flex items-start gap-3">
              <span className="mt-0.5 font-mono tabular-nums text-[#00F5FF]">3.</span>
              <span>
                Use My learning to resume where you left off, and My credentials when you finish a
                course.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <span className="mt-0.5 font-mono tabular-nums text-[#00F5FF]">4.</span>
              <span>
                Optional: appear on the monthly recognition board — off unless you turn it on from
                your profile, under a neutral identifier.
              </span>
            </li>
          </ol>
        </div>

        {/* CTA buttons */}
        <div className="flex w-full flex-col gap-3">
          <Link
            href="/dashboard/membership?welcome=1"
            className="w-full rounded-sm bg-[#00F5FF] py-3 font-mono text-sm font-semibold text-[#050505] transition-opacity hover:opacity-90"
          >
            Open Member HQ
          </Link>
          <Link
            href="/dashboard/student"
            className="w-full rounded-sm border border-white/[0.08] py-3 font-mono text-sm font-semibold text-white/80 transition-colors hover:border-white/20 hover:text-white"
          >
            Go to My learning
          </Link>
        </div>

        {/* Receipt note */}
        <p className="text-xs text-white/70">
          {trialStart
            ? 'Stripe has sent a confirmation email. No yearly charge until your trial ends.'
            : 'Stripe has sent a receipt for your yearly membership payment.'}
          {sessionId && (
            <span className="mt-1 block">
              Session: <code className="text-white/55">{sessionId.slice(0, 16)}...</code>
            </span>
          )}
        </p>
      </motion.div>
    </main>
  );
}
