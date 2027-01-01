// @vitest-environment jsdom

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  AdminCoachingAssessmentReview,
  AdminCoachingPlanForm,
  AdminCoachingSessions,
} from './AdminCoachingMemberDelivery';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let container: HTMLDivElement;
const post = vi.fn(async () => true);

beforeEach(() => {
  post.mockClear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

async function fill(name: string, value: string) {
  const el = container.querySelector(`[name="${name}"]`) as HTMLInputElement | HTMLTextAreaElement;
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto.prototype, 'value')?.set?.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
async function click(label: string) {
  const button = [...container.querySelectorAll('button')].find((b) => b.textContent === label);
  await act(async () => button?.click());
}

const session = {
  id: 's1',
  scheduledAt: '2099-01-01T00:00:00.000Z',
  durationMinutes: 60,
  coachName: 'Phill McGurk',
  meetingUrl: null,
  status: 'scheduled',
  summary: null,
  decisions: [],
};

describe('coaching delivery forms', () => {
  it('sends a booking as an exact instant, not a bare local time', async () => {
    await act(async () =>
      root.render(<AdminCoachingSessions sessions={[]} busy={false} post={post} />)
    );
    await fill('scheduledAt', '2099-01-01T10:00');
    await click('Add session');
    expect(post).toHaveBeenCalledWith('book-session', {
      scheduledAt: new Date('2099-01-01T10:00').toISOString(),
      durationMinutes: 60,
      meetingUrl: '',
    });
  });

  it('asks before cancelling', async () => {
    await act(async () =>
      root.render(<AdminCoachingSessions sessions={[session]} busy={false} post={post} />)
    );
    await click('Cancel session');
    expect(post).not.toHaveBeenCalled();
    await click('Yes, cancel it');
    expect(post).toHaveBeenCalledWith('cancel-session', { sessionId: 's1' });
  });

  it('offers no review until an assessment is submitted', async () => {
    await act(async () =>
      root.render(<AdminCoachingAssessmentReview assessment={null} busy={false} post={post} />)
    );
    expect(container.querySelector('textarea')).toBeNull();
  });

  it('approves the draft plan as edited', async () => {
    const plan = { status: 'draft', focusTitle: 'Quotes', focusDescription: null };
    await act(async () =>
      root.render(<AdminCoachingPlanForm plan={plan} busy={false} post={post} />)
    );
    await fill('focusTitle', 'Quote faster');
    await click('Approve plan for the member');
    expect(post).toHaveBeenCalledWith('approve-plan', {
      focusTitle: 'Quote faster',
      focusDescription: '',
    });
  });
});
