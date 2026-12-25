// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { InteractiveExperiencePlayer } from '@/components/lms/interactive/InteractiveExperiencePlayer';
import { PPE_HEAD } from '@/lib/lms/watch-listen/ppe-experiences';

beforeEach(() => {
  window.localStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

const right = /Keep everyone out from underneath/;

it('keeps the explanation on screen after a right answer, and restarting asks again', async () => {
  render(<InteractiveExperiencePlayer experience={PPE_HEAD} />);
  fireEvent.click(await screen.findByRole('button', { name: right }));
  expect(screen.getByText(/Remove people from the danger first/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Continue to next activity' })).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Restart experience' }));
  expect(screen.queryByText(/Remove people from the danger first/)).toBeNull();
  expect(screen.getByRole('button', { name: right })).toBeTruthy();
});
