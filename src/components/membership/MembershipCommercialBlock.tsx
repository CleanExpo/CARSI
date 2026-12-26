import {
  MEMBERSHIP_INCLUDES_SHORT,
  membershipCommercialLines,
} from '@/lib/lms/membership-offer-copy';

/** Billing and includes copy shown near the yearly membership CTA. */
export function MembershipCommercialBlock({ className = '' }: { className?: string }) {
  return (
    <div className={`space-y-4 text-sm text-slate-700 ${className}`.trim()}>
      <ul className="list-disc space-y-2 pl-5">
        {membershipCommercialLines().map((line) => (
          <li key={line.id}>{line.text}</li>
        ))}
      </ul>
      <div>
        <p className="font-semibold text-slate-900">What&apos;s included</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {MEMBERSHIP_INCLUDES_SHORT.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
