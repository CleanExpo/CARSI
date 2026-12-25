// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LessonMediaPanel } from '@/components/lms/LessonMediaPanel';
import type { LessonMediaResource } from '@/lib/lms/lesson-media';

const media: LessonMediaResource = {
  kind: 'lesson-media',
  label: 'Watch or listen to this lesson',
  video: { src: '/a.mp4', poster: '/a.webp', captions: '/a.vtt', durationSeconds: 65 },
  audio: {
    src: '/a.mp3',
    durationSeconds: 190,
    transcript: [
      { start: 0, text: 'First part.' },
      { start: 20, text: 'Second part.' },
    ],
  },
};

afterEach(cleanup);

describe('LessonMediaPanel', () => {
  it('opens on the video, with captions and the AI disclosure', () => {
    const { container } = render(
      <LessonMediaPanel media={media} practiceHref="#lesson-practice" />
    );
    expect(container.querySelector('video')?.getAttribute('src')).toBe('/a.mp4');
    expect(container.querySelector('track[kind="captions"]')?.getAttribute('src')).toBe('/a.vtt');
    expect(screen.getByText(/AI illustrations, not site photos/)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Try it on a job/ }).getAttribute('href')).toBe(
      '#lesson-practice'
    );
  });

  it('switches to listening with the arrow keys and hides the scenario link without a scenario', () => {
    const { container } = render(<LessonMediaPanel media={media} />);
    fireEvent.keyDown(screen.getByRole('tab', { name: /Watch/ }), { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: /Listen/ }).getAttribute('aria-selected')).toBe('true');
    expect(container.querySelector('audio')?.getAttribute('src')).toBe('/a.mp3');
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('changes speed, follows the voice and jumps to a tapped part', () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const { container } = render(<LessonMediaPanel media={media} />);
    fireEvent.click(screen.getByRole('tab', { name: /Listen/ }));
    const audio = container.querySelector('audio')!;

    fireEvent.click(screen.getByRole('button', { name: '1.25×' }));
    expect(audio.playbackRate).toBe(1.25);

    audio.currentTime = 21;
    fireEvent.timeUpdate(audio);
    const second = screen.getByRole('button', { name: 'Second part.' });
    expect(second.getAttribute('aria-current')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'First part.' }));
    expect(audio.currentTime).toBe(0);
    expect(play).toHaveBeenCalled();
    play.mockRestore();
  });
});
