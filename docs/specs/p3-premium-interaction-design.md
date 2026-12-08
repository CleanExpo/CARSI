# P3 — Premium interaction design and visual polish

**Status:** Targeted interaction pass (no new animation libraries).  
**Stack:** Tailwind `motion-safe` / `motion-reduce`, `app/globals.css` keyframes, `src/lib/interaction-tokens.ts`, existing `Button` + campus shell.

## 1. Interaction audit (summary)

| Surface | Before | Friction |
| --- | --- | --- |
| Learner home cards | Global hover lift on `.learner-home-card` | Reduced-motion users still got hover `transform` (fixed) |
| Campus sidebar / mobile nav | Colour-only transitions; 40px touch targets uneven | Mobile tabs lacked press feedback |
| Primary CTAs (home, enrolled list) | Hover only | Weak touch confirmation |
| Progress bars | Visual fill only | Missing `role="progressbar"` on course cards |
| Quiz results | Static panel; learner variant no `aria-live` | State change easy to miss |
| Buttons (`ui/button`) | `active:scale` always on | Reduced-motion not exempted |
| Loading (quiz enterprise) | `animate-spin` always | Now `motion-safe:animate-spin` |
| Page transitions | Next.js default; marketing uses motion-safe patterns elsewhere | No full-page transition added (out of scope) |
| Journey / smart learning links | Generic focus | Inconsistent with campus focus ring |

**Not changed:** Marketing `@cleanexpo/premium-visuals` (not installed), framer-motion breadth, admin shell (dark inline styles unchanged except prior P2 nav).

## 2. Changes implemented

| Item | Rationale |
| --- | --- |
| `interaction-tokens.ts` | Single export for learner CTAs, card links, progress track |
| `campus-shell` nav + icon buttons | 44px min touch, `motion-safe:active:scale`, reduced-motion override |
| `globals.css` `carsi-quiz-result-enter` | Brief scale-in signals quiz completion (disabled when reduced motion) |
| `globals.css` learner-home reduced motion | Disables hover lift **and** hover transform on cards |
| `EnrolledCourseList` | Shared CTAs + accessible progress bars |
| `LearnerQuizResult` / `EnterpriseQuizResult` | Enter animation class, pass/fail border tone, `aria-live` |
| `LearnerLearningJourneyPanel` / empty guidance | `CARSi_LEARNER_CARD_LINK` |
| `DashboardMobileNav` tabs | Press scale feedback |
| `Button` variants | `motion-reduce:active:scale-100` |

## 3. Design principles applied

- **Purposeful motion:** Quiz result enter = outcome feedback; progress bar fill = orientation (existing `learner-bar-in`).
- **No decorative loops added** on dashboard beyond existing learner-home ambient (already gated).
- **`prefers-reduced-motion`:** Global 0.01ms transition cap in `@layer base` + explicit overrides for learner-home hover and quiz enter.

## 4. Performance impact

- **CSS-only** additions; no extra JS listeners (except existing HoverScale in `motion.tsx` — unused in this pass).
- One keyframe block (~320ms, runs once per quiz submit).
- Touch `active:scale` uses GPU-friendly transform; no layout thrash.
- **Bundle:** No new dependencies.

## 5. Verification

### Automated

```bash
npm run test:unit -- src/lib/interaction-tokens.test.ts
```

### Manual checklist

- [ ] Desktop: learner home card hover lift; primary CTA subtle press.
- [ ] Mobile: bottom tab bar press feedback; nav drawer links ≥44px.
- [ ] Keyboard: campus nav and CTA `focus-visible` ring visible.
- [ ] OS “Reduce motion”: no card hover jump; quiz result appears instantly; buttons do not scale on press.
- [ ] Quiz: submit → result panel animates (motion on); screen reader hears `aria-live` update.
- [ ] Enrolled course list: progress bar exposes `%` to assistive tech.

## 6. Remaining opportunities

- Align `student/page.tsx` local `btn` constants with `interaction-tokens` (duplicate strings).
- Sheet/drawer enter transition for mobile nav (CSS only).
- Standardise `sidebarLinkClass` in journey panel (light shell) with same tokens.
- View Transitions API when premium-visuals package lands on marketing only.