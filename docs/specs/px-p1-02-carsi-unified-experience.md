# PX-P1-02 — Unified CARSI experience (design system)

**Status:** Engineering spec on `main` — public marketing and authenticated LMS remain **intentionally distinct** surfaces united by brand tokens, focus behaviour, and typography.

## 1. Shared brand foundations

| Token / asset | Source | Usage |
|---------------|--------|--------|
| Primary blue `#146fc2` / accent `#2490ed` | `app/globals.css` `--text-accent`, `--carsi-blue` | CTAs, kickers, active nav |
| Orange accent `#ed9d24` | `--carsi-orange` | Highlights, secondary CTAs |
| Campus background `#f6f8fb` | `--bg-deep` | LMS app canvas |
| Display / body fonts | `--font-display` (Fraunces), Manrope body | Marketing + learner home hero |
| Focus ring | Global `:focus-visible` + `CAMPUS_FOCUS_RING_CLASS` | All interactive chrome |

**Logo & voice:** IICRC-approved provider wording per `src/lib/iicrc/approved-wording.ts` — unchanged across surfaces.

## 2. Public marketing visual language

- **Chrome:** `PUBLIC_CHROME_*` (dark editorial) or `PUBLIC_LIGHT_*` (homepage / light pages) in `src/components/landing/public-shell-width.ts`.
- **Layout:** Full-bleed storytelling, gradient heroes, rounded-full marketing CTAs (`AnimatedHero`).
- **Navigation:** Minimal primary links + disclosure menus (`TrainingMenu`, `ResourcesMenu`).
- **Footer:** Dense discovery map — not duplicated in the header.

*Intentional:* cinematic light/dark marketing; not the same white sidebar as the LMS.

## 3. Learner application visual language

- **Shell:** White sidebar `LMSContextPanel`, slate borders, campus kicker — `src/lib/campus-shell.ts`.
- **Learner home hero:** Dark gradient panel `.learner-home-surface--hero` — **field cockpit** mood inside the app (not a bug).
- **Course player:** `LearnCourseShell` — utilitarian light shell; progress and lesson chrome prioritise readability.
- **Components:** Prefer `src/components/ui/*` (shadcn) for forms, dialogs, buttons inside the app.

*Intentional:* darker hero band on home only; rest of LMS stays light professional campus.

## 4. Typography

| Role | Marketing | LMS shell |
|------|-----------|-----------|
| Eyebrow / kicker | `LANDING_EYEBROW_CLASS` (11px, wide tracking) | `CAMPUS_SHELL_KICKER_CLASS` (10px) |
| Page title | `LANDING_DISPLAY_H2_CLASS` | `CAMPUS_SHELL_SECTION_TITLE_CLASS` |
| Body | `LANDING_LEAD_CLASS` / slate scale | `text-sm` / `text-slate-600` |
| Data | — | `tabular-nums` on progress |

## 5. Colour tokens

Authoritative runtime tokens: **`app/globals.css` `@layer base :root`**.  
TypeScript mirror for charts/status: **`src/lib/design-tokens.ts`** (campus spectral set — not the legacy OLED doc in `docs/DESIGN_SYSTEM.md`).

## 6. Spacing scale

- Marketing sections: Tailwind `py-16`–`py-24`, shell gutter `PUBLIC_SHELL_INNER_CLASS`.
- LMS: `px-4` sidebar, `gap-3` nav links, dashboard cards `rounded-[1.25rem]` via `.learner-home-card`.

## 7. Button hierarchy

| Context | Pattern |
|---------|---------|
| Marketing primary | Filled blue pill (`AnimatedHero` Start learning) |
| Marketing secondary | Outline / ghost pills |
| App primary | `Button` `default` or `gradient` variant |
| App destructive | `Button` `destructive` |
| Sidebar / sign-out | `campusNavLinkClassName` (textual row, not shadcn Button) |

## 8. Form standards

- App: `Input`, `Label`, `Form` from `src/components/ui/` — `focus-visible:ring-ring` tied to `--ring`.
- Auth pages: `auth-forms` + zod parity tests.
- Errors: visible text + `aria-invalid` where wired.

## 9. Card standards

- Marketing: editorial sections, optional glass on dark chrome.
- Learner home: `.learner-home-surface` / `.learner-home-card` in `globals.css`.
- App tables/dialogs: shadcn `Card` with campus border tokens.

## 10. Interaction & focus

- Global `outline: none` + box-shadow focus in `globals.css`.
- Public links: `focus-visible:ring-[#2490ed]/35–45` in `public-shell-width.ts`.
- Campus: `CAMPUS_FOCUS_RING_CLASS` on nav links and icon buttons (PX-P1-02).
- `prefers-reduced-motion` honoured globally in `globals.css`.

## 11. Responsive rules

- Public: `lg:` desktop nav; `MobileNav` sheet < `lg`.
- LMS: `md:` persistent sidebar; `DashboardMobileNav` bottom tabs + drawer < `md`.
- Touch targets: minimum `min-h-11` on mobile nav links (aligned with public mobile menu).

## 12. Accessibility (WCAG 2.2 AA target)

- Keyboard: Escape closes mobile/disclosure menus (public + LMS).
- Current page: `aria-current="page"` on active dashboard nav links (PX-P1-02).
- Sign-out: real `<a href="/api/auth/logout">` in sidebar for no-JS parity (e2e).
- Automated: `src/components/auth/auth-forms.a11y.test.tsx`, disclosure menu tests.

## Implementation map (PX-P1-02)

| Area | Change |
|------|--------|
| `src/lib/campus-shell.ts` | **New** — shared LMS chrome class helpers |
| `LMSContextPanel.tsx` | Removed inline `style={}` on nav links and aside shadow |
| `DashboardMobileNav.tsx` | Same tokens + focus rings + `aria-current` |
| `docs/DESIGN_SYSTEM.md` | Legacy “Scientific Luxury” — **do not use for CARSI customer UI**; follow this spec + `globals.css` |

## Remaining inconsistencies (acceptable or backlog)

| Item | Notes |
|------|--------|
| Learner home dark hero vs white sidebar | **Intentional** product signal |
| Public dark footer vs light homepage | **Intentional** |
| `design-tokens.ts` TW.* OLED helpers | Admin/legacy council UI only — not learner-facing |
| Course player top bar | Uses learn-specific layout; not merged into campus-shell yet |
| Pricing page | Marketing composition; shares colours but not campus-shell |
| Full responsive visual QA | Requires manual/browser pass per breakpoint |

## Verification

```bash
npx vitest run --config config/vitest.config.ts \
  src/lib/campus-shell.test.ts \
  src/components/layout/DashboardMobileNav.signout.test.tsx \
  src/components/auth/auth-forms.a11y.test.tsx
```

Manual: spot-check `/`, `/pricing`, `/dashboard/student`, `/dashboard/learn/...` at 375px, 768px, 1280px.