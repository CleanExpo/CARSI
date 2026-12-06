import { describe, expect, it } from 'vitest';

import {
  ADMIN_NAV_ITEMS,
  ADMIN_OPS_QUEUE_ITEMS,
  FACILITY_COURSE_ADMIN_ID,
  isAdminNavItemActive,
} from '@/lib/admin/admin-nav';

describe('admin navigation IA', () => {
  it('has unique hrefs for in-app items', () => {
    const hrefs = ADMIN_NAV_ITEMS.filter((i) => !i.newTab).map((i) => i.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it('lights only Facility on the facility course editor', () => {
    const path = `/admin/courses/${FACILITY_COURSE_ADMIN_ID}/edit`;
    const courses = ADMIN_NAV_ITEMS.find((i) => i.label === 'Courses')!;
    const facility = ADMIN_NAV_ITEMS.find((i) => i.label === 'Facility')!;
    expect(isAdminNavItemActive(path, courses)).toBe(false);
    expect(isAdminNavItemActive(path, facility)).toBe(true);
  });

  it('lists five operational queues on the dashboard', () => {
    expect(ADMIN_OPS_QUEUE_ITEMS.map((i) => i.label).sort()).toEqual(
      [
        'Assessments',
        'Coaching approvals',
        'Contacts',
        'IICRC CEC',
        'Unfulfilled Payments',
      ].sort()
    );
  });

  it('does not activate external coaching marketing tab', () => {
    const ext = ADMIN_NAV_ITEMS.find((i) => i.href === '/ccw-training')!;
    expect(isAdminNavItemActive('/admin/coaching-members', ext)).toBe(false);
  });
});