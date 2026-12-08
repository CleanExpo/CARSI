# P2 — LMSContextPanel design system refactor

**Scope:** Maintainability only — no navigation, entitlement, or layout behaviour changes.

## Before (Phase 1 / pre-PX-P1-02)

| Location | Inline style |
| -------- | ------------ |
| `NavLink` active | `background: #eef7ff`, `color: #146fc2`, `border: 1px solid #b8dbfb` |
| `NavLink` inactive | `color: #475569`, `border: 1px solid transparent` |
| `<aside>` | `boxShadow: 1px 0 0 rgba(15,23,42,0.04)` |

Dynamic styles were **not** required — active state is a boolean from `isDashboardNavActive`.

## After

| Concern | Token / component |
| ------- | ----------------- |
| Nav link states | `campusNavLinkClassName()` in `src/lib/campus-shell.ts` |
| Aside chrome | `CAMPUS_ASIDE_CLASS` (Tailwind shadow) |
| Header / scroll / footer | `CAMPUS_SIDEBAR_*_CLASS` |
| Active dot | `CAMPUS_NAV_ACTIVE_DOT_CLASS` |
| Row markup | `CampusSidebarNavLink` shared with `LearnerContextualNavBlock` |

**Inline `style={}` in `LMSContextPanel.tsx`:** none.

## Dynamic styles

None remain in this panel. Loading/entitlement UI lives in `LearnerContextualNavBlock` (class-based).

## Verification

```bash
npx vitest run --config config/vitest.config.ts \
  src/lib/campus-shell.test.ts \
  src/lib/learner-contextual-nav.test.ts \
  src/components/layout/DashboardMobileNav.signout.test.tsx
```