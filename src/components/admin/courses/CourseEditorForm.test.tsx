// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const toast = vi.hoisted(() => vi.fn());
const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));
vi.mock('@/components/admin/MarkdownEditor', () => ({ MarkdownEditor: () => null }));

import { CourseEditorForm } from './CourseEditorForm';

const course = {
  id: 'c1', slug: 'demo', title: 'Demo', description: 'About.', thumbnailUrl: '', isFree: true,
  priceAud: 0, published: false, contentDigest: 'digest-when-opened',
  modules: [{ id: 'm1', title: 'Module', textContent: '<p>Text</p>', videoUrl: '', orderIndex: 0 }],
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('CourseEditorForm', () => {
  it('saves with the digest it loaded, and stays open when the server says the course changed', async () => {
    const detail = 'Course content changed. Reload before saving.';
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
      init?.method === 'PATCH'
        ? new Response(JSON.stringify({ detail }), { status: 409 })
        : new Response(JSON.stringify({ course }))
    );
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
    const { container } = render(<CourseEditorForm courseId="c1" />);
    await screen.findByText('Edit course');
    fireEvent.submit(container.querySelector('form')!);
    await waitFor(() => expect(toast).toHaveBeenCalledWith({ title: detail, variant: 'destructive' }));
    const patch = fetchMock.mock.calls.find(([, init]) => init?.method === 'PATCH')!;
    expect(JSON.parse(String(patch[1]!.body))).toMatchObject({ contentDigest: 'digest-when-opened' });
    expect(router.push).not.toHaveBeenCalled();
  });
});
