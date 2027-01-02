import { readFileSync } from 'node:fs';

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

/**
 * On a phone, Margot's button sat on top of the "More" tab, and on top of "Sign out" in the menu
 * that tab opens, so a tap opened the chat instead (browser journeys, 30/12/2026). Tailwind
 * classes ARE this layout, so the test reads the classes the browser receives.
 */
vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard/student',
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));
vi.mock('@/components/auth/auth-provider', () => ({
  useAuth: () => ({ user: { email: 'learner@example.test' }, signOut: vi.fn() }),
}));

import FloatingChatGate from '@/components/lms/FloatingChatGate';

/** Classes on the fixed box that holds Margot's button (not the full-screen drag bounds). */
function chatClasses(aboveTabBar?: boolean): string[] {
  const html = renderToStaticMarkup(<FloatingChatGate aboveTabBar={aboveTabBar} />);
  const match = html.match(/class="(fixed right-3[^"]*)"/);
  if (!match) throw new Error(`Margot's box not found in: ${html}`);
  return match[1].split(' ');
}
const zIndex = (classes: string) => Number(classes.match(/\bz-\[?(\d+)\]?/)?.[1]);
const read = (path: string) => readFileSync(path, 'utf8');

describe("Margot's button and the phone tab bar", () => {
  it('sits above the tab bar on phones, and only returns to the corner when the bar is hidden', () => {
    const classes = chatClasses(true);
    const rem = Number(classes.join(' ').match(/bottom-\[calc\(([\d.]+)rem\+env/)?.[1]);
    // The bar is 53px plus its border; the safe-area inset is added separately by both.
    expect(rem * 16).toBeGreaterThan(54);
    expect(classes).toContain('md:bottom-6');
    // The bar shows up to `md`, so an `sm:` drop back to the corner would cover it on wide phones.
    expect(classes.filter((c) => c.startsWith('sm:bottom'))).toEqual([]);
  });

  it('stays in the corner on public pages, which have no tab bar', () => {
    expect(chatClasses()).toEqual(expect.arrayContaining(['bottom-3', 'sm:bottom-6']));
  });

  it('the dashboard, which draws the tab bar, asks for the raised position', () => {
    const layout = read('app/(dashboard)/layout.tsx');
    expect(layout).toContain('<DashboardMobileNav />');
    expect(layout).toMatch(/<FloatingChatGate aboveTabBar \/>/);
  });

  it('the open menu covers Margot, so Sign out can be tapped', () => {
    const drawer = read('src/components/layout/DashboardMobileNav.tsx').match(
      /className="(fixed inset-0 [^"]*)"/
    )?.[1];
    expect(zIndex(drawer ?? '')).toBeGreaterThan(zIndex(chatClasses(true).join(' ')));
  });
});
