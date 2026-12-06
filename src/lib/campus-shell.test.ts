import { describe, expect, it } from 'vitest';

import { campusNavLinkClassName } from './campus-shell';

describe('campus-shell', () => {
  it('marks active and inactive nav links with token-aligned classes', () => {
    const active = campusNavLinkClassName(true);
    expect(active).toContain('bg-[#eef7ff]');
    expect(active).toContain('text-[#146fc2]');
    expect(active).toContain('focus-visible:ring-[#2490ed]/40');
    expect(active).toContain('min-h-[44px]');

    const inactive = campusNavLinkClassName(false);
    expect(inactive).toContain('text-slate-600');
    expect(inactive).not.toContain('bg-[#eef7ff]');
  });
});
