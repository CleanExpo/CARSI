# Product analytics, conversion measurement & performance — audit

**Scope:** Consent-gated `CarsiProductEventCollector`, funnel events (`trackFunnelEvent`), GA4 + PostHog clients, and representative public/learner routes.  
**Evidence rule:** Lab/build and unit tests are cited with commands; **field Core Web Vitals were not measured in this session** (no production URL Lighthouse run).

---

## 1. Executive summary

| Area                 | Verdict                                                                                                                                                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Architecture         | **Sound** — dual layer: funnel events (commerce) + product click events (`data-carsi-*`); GP-731 consent; wire guard (`screenCollect`); private routes excluded (`isCountedPath`).                                       |
| Critical bug (fixed) | **`isValidCarsiContext` regex was too narrow** — documented `learner-journey:*`, `interactive-hub:*`, `home:hero`, `nav:training-menu` clicks were **silently dropped** before GA4/PostHog. Extended allow-list + tests. |
| Funnel coverage      | **Partial** — strong through `checkout_started`; purchase/completion mostly **server-side** or campaign attribution DB, not client funnel events.                                                                        |
| Coaching conversion  | **Improved** — `coaching_cta` on monthly subscribe button (`ccw-training:subscribe`); discovery CTAs already tagged. No `coaching_checkout_started` funnel event (by design today).                                      |
| Privacy              | **Strong** — PII regex blocks on params; dashboard/admin/learn paths not counted; consent required for send.                                                                                                             |
| Performance          | **Not lab-scored here** — `next build` completes; no repo-root `test:lighthouse`. Prior BACKLOG notes LCP misses; SSR hero tests document LCP intent.                                                                    |

---

## 2. Analytics implementation map

| Layer                | Module                                 | Role                                          |
| -------------------- | -------------------------------------- | --------------------------------------------- |
| Collector            | `CarsiProductEventCollector.tsx`       | Capture-phase click delegation                |
| Product send         | `track-carsi-product-event.ts`         | GA4 + PostHog                                 |
| Funnel send          | `track-funnel-event.ts`                | `course_view` … `membership_checkout_started` |
| Consent              | `consent.ts`, `consent-client.ts`      | Storage, wire screen, withdraw                |
| GA4                  | `ga4-client.ts`                        | Queue until `markGa4Configured()`             |
| PostHog              | `posthog-client.ts`                    | Same consent + `scrubPostHogEvent`            |
| Public allow-list    | `public-routes.ts`                     | Synced with `consent.test.ts` walk            |
| Attribution (server) | `event-attribution.ts`, checkout route | Journey cookie stages incl. `purchase`        |
| Mount                | `app/layout.tsx`                       | Collector + GA bootstrap                      |

**Providers (env):** `NEXT_PUBLIC_GA_MEASUREMENT_ID`, `NEXT_PUBLIC_POSTHOG_KEY` (optional); server `GA4_MEASUREMENT_PROTOCOL_*` for purchase (`.env.example`).

---

## 3. Event validation results

### 3.1 Automated tests (this workspace)

```bash
npm run test:unit -- \
  src/lib/analytics/consent.test.ts \
  src/components/analytics/CarsiProductEventCollector.test.tsx \
  src/lib/analytics/resolve-carsi-data-event-target.test.ts \
  src/lib/analytics/carsi-link-path.test.ts \
  src/lib/analytics/posthog-consent.test.ts \
  src/lib/analytics/ga4-queue.test.ts \
  src/lib/analytics/ga4-private-page.test.ts
```

| Result     | Count                                                                                       |
| ---------- | ------------------------------------------------------------------------------------------- |
| **Passed** | **106+** tests (consent suite includes wire-screen, PII rejection, funnel param allow-list) |

**Collector test:** allow-listed `role-guide:*` and `learner-journey:lesson:*` fire; forged email context does not.

### 3.2 Product events (`data-carsi-event`)

| Event                  | Instrumented surfaces                                                           | Context validation                                                                    |
| ---------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `course_cta`           | `CourseCard`, role-guide start-here, pathfinder, journey panel, interactive hub | Allow-list in `consent.ts` (fixed)                                                    |
| `coaching_cta`         | Hero, Training menu, pathfinder, **subscribe button**                           | `home:hero`, `nav:training-menu`, `hub:pathfinder:coaching`, `ccw-training:subscribe` |
| `role_guide_start`     | `RoleGuideHubViewTracker` (`hub`)                                               | Once per mount                                                                        |
| `marketing_pack_build` | `CoachingMarketingPackPage`                                                     | `coaching-marketing`                                                                  |
| `employer_trust_cta`   | Role-guide employer cards                                                       | `role-guide:slug:employer-N`                                                          |

**Naming:** Stable constants in `carsi-events.ts` — **consistent**.

**Duplicates:** Collector fires **once per click**; `course_view` fires **once per course slug mount** — no duplicate guard on strict navigation remounts (expected).

**Missing (pre-fix):** All journey + interactive-hub + home/nav coaching contexts — **FIXED** (see §6).

### 3.3 Funnel events (imperative)

| Event                         | Fired from                               | Consent           |
| ----------------------------- | ---------------------------------------- | ----------------- |
| `course_view`                 | `CourseViewTracker` on `/courses/[slug]` | Yes + public path |
| `enrol_click`                 | `EnrolButton`, `GuestEnrolForm`          | Yes               |
| `checkout_started`            | Same, on Stripe redirect                 | Yes               |
| `membership_view`             | Subscribe page client                    | Yes               |
| `membership_checkout_started` | `membership-checkout.ts`                 | Yes               |

**Not in client funnel API:**

| Stage                      | Measurement today                                      |
| -------------------------- | ------------------------------------------------------ |
| Visitor / catalogue browse | Page views only (GA default) unless `course_cta` click |
| Purchase completed         | Server MP / webhooks; attribution `purchase` stage     |
| Learning start             | **No** `learning_start` event                          |
| Course completion          | Email lifecycle + DB; **no** client funnel event       |

---

## 4. Funnel coverage matrix

| Step                | _measurable client event_            | Gap                                                                 |
| ------------------- | ------------------------------------ | ------------------------------------------------------------------- |
| Visitor → Catalogue | GA page_view on `/courses` (counted) | No `catalogue_view` product event                                   |
| Catalogue → Detail  | `course_cta` + navigation            | OK                                                                  |
| Detail view         | `course_view`                        | OK                                                                  |
| Enrol click         | `enrol_click`                        | OK                                                                  |
| Checkout            | `checkout_started`                   | OK                                                                  |
| Purchase            | Server-side / attribution            | No client `purchase` (intentional — PII/value on server)            |
| Learning start      | —                                    | **Gap**                                                             |
| Completion          | —                                    | **Gap** (ops/cron/email only)                                       |
| Coaching discovery  | `coaching_cta`                       | OK post-fix on subscribe                                            |
| Coaching purchase   | Stripe redirect only                 | **Gap** — no `coaching_checkout_started` (use Stripe + webhook ops) |

**Funnel continuity:** Logical in GA4 only if explorer links `course_view` → `enrol_click` → `checkout_started` on **same client** with consent; cross-device breaks without User-ID (not implemented — good for privacy).

---

## 5. Consent & privacy review

| Control                   | Implementation                                                                                     |
| ------------------------- | -------------------------------------------------------------------------------------------------- |
| Opt-in                    | `getAnalyticsChoice() === 'granted'` gates all sends                                               |
| Withdraw                  | `withdrawAnalytics()` — PostHog opt-out, queue reset                                               |
| Wire guard                | `screenCollect` strips PII patterns, unknown params                                                |
| Private pages             | `/dashboard`, `/admin`, `/dashboard/learn`, etc. — **no events sent** (`ga4-private-page.test.ts`) |
| Context forge             | Invalid `data-carsi-context` dropped at collector **and** wire                                     |
| Checkout                  | `analytics_consent` field on Stripe session (GP-732)                                               |
| Funnel membership payload | No account grace/lapse in third parties (`funnel-events.ts`)                                       |

**PII:** `carsi_context` must not contain email — tested. `course_title` allowed as catalogue text only.

---

## 6. Changes delivered (measurable)

| ID                | Issue                                                     | Fix                                                      | Evidence                                                                                   |
| ----------------- | --------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| **ANALYTICS-001** | Narrow `CARSi_CONTEXT_VALUE` rejected shipped UI contexts | Extended regex in `consent.ts`                           | `consent.test.ts` + `CarsiProductEventCollector.test.tsx` **91 tests pass** in focused run |
| **ANALYTICS-002** | Coaching subscribe click untagged                         | `data-carsi-event` on `BusinessCoachingMonthlySubscribe` | `ccw-training:subscribe` allow-listed                                                      |
| **ANALYTICS-003** | Docs drift                                                | Updated `docs/product/analytics-events.md`               | Coaching + allow-list note                                                                 |

**Before fix (lab proof):** Node one-liner against old regex — **8/8 documented contexts returned `false`** (captured in investigation).

---

## 7. Performance investigation

### 7.1 What was measured (lab)

| Measurement                       | Result                                                                                | Type           |
| --------------------------------- | ------------------------------------------------------------------------------------- | -------------- |
| `npm run build`                   | **Completes** (~37–98s this env)                                                      | Build lab      |
| Route-weight table                | **Not emitted** in Next 16 build stdout (no `test:lighthouse` in root `package.json`) | —              |
| Unit: `AnimatedHero.ssr.test.tsx` | Hero headline server-rendered for LCP                                                 | Regression lab |
| Unit: `RouteLoadingSkeleton.tsx`  | Comment documents mobile LCP motivation for skeleton loading routes                   | Design intent  |

### 7.2 What was **not** measured (field)

| Metric                                                                         | Status                                                                 |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| LCP, INP, CLS on `/`, `/courses`, `/courses/[slug]`, `/dashboard`, learn shell | **No Lighthouse run** — requires deployed URL or local server + Chrome |
| RUM / CrUX                                                                     | **Not available** in repo                                              |

**Historical note (not re-verified):** `docs/governance/BACKLOG.md` records LCP **3.3–4.1s** vs &lt;2.5s target on “every measured page” (dated 2026-08-17). Treat as **prior signal**, not current score.

### 7.3 Architecture factors (static review)

| Factor     | Observation                                                                                                       |
| ---------- | ----------------------------------------------------------------------------------------------------------------- |
| JS bundles | App Router + client islands on marketing and LMS shell — expect largest JS on **lesson player** and **dashboard** |
| Images     | Next `Image` on hero/logo; course media via Cloudinary patterns (elsewhere)                                       |
| SSR        | Course detail server component + `CourseViewTracker` client island — good for SEO/`course_view`                   |
| DB         | Learner/coaching dashboards `force-dynamic` — TTFB tied to DB, not cached static                                  |
| CSR        | Coaching portal dark shell, Margot chat — client weight on learn routes                                           |

**Bottleneck hypotheses (unmeasured):** lesson player client JS; dashboard enrollment queries; hero/media on homepage without fresh CWV numbers.

---

## 8. Issue register (open)

| ID                | Sev | Item                                                                                          |
| ----------------- | --- | --------------------------------------------------------------------------------------------- |
| **PERF-001**      | P1  | No automated CWV gate in root CI (TESTING_GUIDE references legacy `apps/web` lighthouse)      |
| **ANALYTICS-004** | P2  | No client `learning_start` / `course_complete` for product funnel                             |
| **ANALYTICS-005** | P2  | Coaching monthly checkout — only Stripe + ops email; no funnel analogue to `checkout_started` |
| **ANALYTICS-006** | P3  | `course_view` on remount/Strict Mode may double in dev (React) — monitor in prod only         |
| **PERF-002**      | P2  | Turbopack build warning: `fs.statSync` in `load-admin-catalog.ts` traces broad server graph   |

---

## 9. Remaining dependencies

| Dependency                      | Purpose                              |
| ------------------------------- | ------------------------------------ |
| `NEXT_PUBLIC_GA_MEASUREMENT_ID` | Client GA4                           |
| `NEXT_PUBLIC_POSTHOG_KEY`       | Product + funnel mirror              |
| Cookie banner + stored consent  | Events otherwise no-op               |
| GA4 DebugView / PostHog live    | Manual smoke (product-excellence §9) |
| Stripe webhook + MP secret      | Purchase server events               |
| Production URL                  | Field CWV + funnel smoke             |

**Recommended verification (human):**

1. Accept cookies → click catalogue card → DebugView `course_cta` + `catalogue:slug`.
2. Open course → `course_view`.
3. Enrol → `enrol_click`, `checkout_started`.
4. Journey panel link → `course_cta` + `learner-journey:…` (**regression test for ANALYTICS-001**).
5. `/ccw-training` subscribe → `coaching_cta` + `ccw-training:subscribe`.

**Recommended performance (lab):**

```bash
# After `npm run start` on production build:
npx lighthouse https://localhost:3000/ --only-categories=performance --output=json
# Repeat for /courses, representative /courses/<slug>, /dashboard (signed-in cookie)
```

Compare JSON `audits.largest-contentful-paint`, `cumulative-layout-shift`, experimental INP — label results **lab**, not field.

---

## 10. Conclusion

CARSI **can** measure top-of-funnel commerce and Phase-5 product CTAs **when consent and env keys are set**, after fixing the context allow-list. **Purchase and completion** rely on server/ops paths — plan reporting in GA4/Stripe/admin, not client funnel alone. **Core Web Vitals were not improved or measured numerically in this pass**; next step is Lighthouse on a production candidate with recorded JSON attached to release verification.

**Document status:** Complete for engineering; field CWV and staging analytics smoke pending §9.
