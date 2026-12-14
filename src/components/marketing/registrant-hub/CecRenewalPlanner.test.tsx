// @vitest-environment jsdom
/**
 * The planner as a reader meets it: today's date is read on every render, a cleared hours field
 * is not silently zero, each rejection says what to fix, an unknown level cannot crash it, and
 * the countdown reads correctly for one day.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  usePathname: () => '/registrant-hub',
  useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }),
  useSearchParams: () => new URLSearchParams(),
}));

import { CecRenewalPlanner } from './CecRenewalPlanner';

function setToday(iso: string) {
  vi.setSystemTime(new Date(`${iso}T12:00:00`));
}

function fill(start: string, hours: string) {
  fireEvent.change(screen.getByLabelText(/current CEC renewal cycle start/i), {
    target: { value: start },
  });
  fireEvent.change(screen.getByLabelText(/CEC hours already completed/i), {
    target: { value: hours },
  });
}

describe('CecRenewalPlanner', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    setToday('2026-12-14');
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('re-reads today on every render, so a result is never a day old', () => {
    const { rerender } = render(<CecRenewalPlanner />);
    fill('2022-12-14', '0');
    expect(screen.getByText(/0 days away/)).toBeTruthy();
    setToday('2026-12-15');
    rerender(<CecRenewalPlanner />);
    expect(screen.getByText(/1 day ago/)).toBeTruthy();
    expect(screen.getByText('Past your cycle end')).toBeTruthy();
  });

  it('uses the singular for one day', () => {
    render(<CecRenewalPlanner />);
    fill('2022-12-15', '0');
    expect(screen.getByText(/1 day away/)).toBeTruthy();
    expect(screen.queryByText(/1 days/)).toBeNull();
  });

  it('does not show a monthly pace when no full month is left', () => {
    render(<CecRenewalPlanner />);
    fill('2022-12-14', '0');
    expect(screen.queryByText(/hours a month/)).toBeNull();
    fill('2022-12-20', '0');
    expect(screen.queryByText(/hours a\s*month/)).toBeNull();
    expect(screen.getByText(/before your cycle ends/i)).toBeTruthy();
  });

  it('says hours are missing when the field is cleared, not that all 14 are outstanding', () => {
    render(<CecRenewalPlanner />);
    fill('2022-12-14', '14');
    fill('2022-12-14', '');
    expect(screen.getByText(/Enter the CEC hours you have completed/i)).toBeTruthy();
    expect(screen.queryByText(/of 14 CECs/)).toBeNull();
  });

  it('asks for the hours, not the date, when the hours are rejected', () => {
    render(<CecRenewalPlanner />);
    fill('2022-12-14', '-1');
    expect(screen.getByText(/hours.*0 or more/i)).toBeTruthy();
    expect(screen.queryByText(/Enter the date your current cycle started/)).toBeNull();
  });

  it('says a cycle that has not started cannot hold credit', () => {
    render(<CecRenewalPlanner />);
    fill('2027-01-01', '14');
    expect(screen.getByText(/start date is in the future/i)).toBeTruthy();
    expect(screen.queryByText('Requirement met')).toBeNull();
  });

  it('keeps showing the rule when the select reports a level it does not know', () => {
    render(<CecRenewalPlanner />);
    const select = screen.getByLabelText(/certification level/i) as HTMLSelectElement;
    act(() => {
      select.innerHTML = '<option value="">none</option>';
      fireEvent.change(select, { target: { value: '' } });
    });
    expect(screen.getByRole('link', { name: /Check it on iicrc\.org/i })).toBeTruthy();
  });

  it('does not tell the reader the renewal notice shows their CEC status', () => {
    render(<CecRenewalPlanner />);
    expect(document.body.textContent).not.toMatch(/renewal notice\s+shows/i);
    expect(document.body.textContent).toMatch(/online profile/i);
  });
});
