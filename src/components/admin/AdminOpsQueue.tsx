import { ArrowRight } from 'lucide-react';
import Link from 'next/link';

import { ADMIN_OPS_QUEUE_ITEMS } from '@/lib/admin/admin-nav';
import { cn } from '@/lib/utils';

/**
 * Task-oriented shortcuts for queues that are not surfaced on the revenue dashboard.
 */
export function AdminOpsQueue() {
  return (
    <section className="mb-8 rounded-3xl border border-white/10 bg-white/[0.03] p-5">
      <PlatformSectionTitle
        title="Operational queues"
        description="Inbox-style work — contacts, payments, CEC, assessments, and coaching approvals."
      />
      <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {ADMIN_OPS_QUEUE_ITEMS.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              className={cn(
                'group flex h-full flex-col rounded-2xl border border-white/[0.07] bg-black/20 p-4',
                'transition-colors hover:border-[#2490ed]/35 hover:bg-[#2490ed]/[0.06]'
              )}
            >
              <span className="text-sm font-semibold text-white/90 group-hover:text-white">
                {item.label}
              </span>
              <span className="mt-1 flex-1 text-xs leading-relaxed text-white/45">{item.task}</span>
              <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-[#7ec5ff]">
                Open
                <ArrowRight className="h-3 w-3" aria-hidden />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PlatformSectionTitle({ title, description }: { title: string; description: string }) {
  return (
    <div>
      <h2 className="text-sm font-semibold text-white/88">{title}</h2>
      <p className="mt-1 text-xs text-white/45">{description}</p>
    </div>
  );
}