# CARSI — Public website UX audit (route inventory & findings register)

**Audit date:** 2026-12-02  
**Method:** Repository route inventory + template/source review per page family. **Not** a manual visual pass of every live URL.

## Coverage honesty

| Scope                                                                                                                                         |                  Count | Inspected how                                                                                             |
| --------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------: | --------------------------------------------------------------------------------------------------------- |
| **Total `app/**/page.tsx` files (whole product)**                                                                                             |                **182** | File inventory                                                                                            |
| **Public marketing `page.tsx` files**                                                                                                         |                 **97** | All families mapped; **1 representative route per family** read in source (+ industry/role cross-cutting) |
| **Dynamic public URLs** (courses, pathways, jobs, research, calendar, designations, submit types, interactive experiences, start-smart slugs) |     **N × DB/content** | Sitemap + `hasPublicCoursePage` tests; **not** per-slug browser QA                                        |
| **Authenticated / admin / coaching routes**                                                                                                   |                 **85** | Listed for footprint only; **out of scope** for this public UX audit                                      |
| **Browser visual QA (desktop/mobile)**                                                                                                        | **Sample recommended** | See §6 — **not executed in this agent session**                                                           |

We **do not** claim all 182 pages were manually UX-tested. We claim **97 public route files** are inventoried and **17 template families** were code-reviewed.

---

## 1. Route inventory (public)

Source: `src/lib/marketing/public-route-inventory.ts` (counts) + `app/(public)/**` + `app/page.tsx`.

| Family        | Static routes | Dynamic patterns                   | Primary template                             |
| ------------- | ------------: | ---------------------------------- | -------------------------------------------- |
| Homepage      |             1 | —                                  | `app/page.tsx` (outside `(public)` layout)   |
| Courses       |             4 | `/courses/[slug]`, payment-success | `CoursePublicDetail`                         |
| Pathways      |             2 | `/pathways/[slug]`                 | Pathways hub + detail                        |
| Industries    |            25 | —                                  | `IndustryPageLayout` Track 1/2               |
| Role guides   |             7 | —                                  | `AuthorityPageView`                          |
| CCW           |             7 | —                                  | CCW training + city pages                    |
| Events        |             3 | —                                  | Roadshow funnel                              |
| Legal & trust |             8 | —                                  | Pricing, contact, policies                   |
| Marketing hub |            21 | —                                  | Authority, resources, media, subscribe, etc. |
| Calendar      |             2 | `/calendar/[id]`                   | Calendar                                     |
| Jobs          |             3 | `/jobs/[id]`                       | Jobs board                                   |
| Research      |             2 | `/research/[slug]`                 | Research articles                            |
| Submit        |             3 | `/submit/[type](/*)`               | Community submit                             |
| Verify        |             3 | credentials                        | Public verify                                |
| Designations  |             2 | `/designations/[slug]`             | Designation pages                            |
| Interactive   |             2 | `[experienceId]`                   | Interactive hub                              |
| Start Smart   |             2 | `[slug]`                           | Start business guides                        |

**Sitemap-indexable static paths:** `app/sitemap.ts` (plus dynamic courses, pathways, publishable role guides, professional directory when live).

**Non-public (excluded from UX findings):** 5 auth, 34 dashboard, 30 admin, 15 coaching-portal `page.tsx` files.

---

## 2. Template-level assessment (by family)

| Family           | Purpose clarity    | Hierarchy / CTA          | Nav / linking                   | SEO (code)                 | A11y notes                              |
| ---------------- | ------------------ | ------------------------ | ------------------------------- | -------------------------- | --------------------------------------- |
| Homepage         | Strong             | Sectioned landing stack  | Nav + footer; industries strip  | Metadata + FAQSchema       | **Fixed:** `main#main-content` landmark |
| `(public)` shell | —                  | Light chrome             | `PublicNavbar` + `PublicFooter` | metadataBase               | `main#main-content` in layout           |
| Courses          | Strong             | `CoursePublicDetail`     | Breadcrumbs/schema              | Rich JSON-LD               | Course template mature                  |
| Pricing          | Commercial         | Tier cards               | Training menu entry             | Canonical                  | Needs periodic price sync QA            |
| Industries       | Sector training    | Track 2 > Track 1 polish | P2 hub + discovery footer       | 6/24 full canonical helper | Dark hub vs light sector footers        |
| Role guides      | Job intent         | Authority template       | Hub ↔ industries P2             | Per-guide metadata         | Strong sourced claims UX                |
| Pathways         | Sequences          | Hub + slug pages         | Linked from home/journey        | In sitemap                 | —                                       |
| CCW / events     | Conversion funnels | Event CTAs               | Cross-links from home           | High-priority sitemap      | Success/checkin noindex (correct)       |
| Legal            | Trust              | Plain                    | Footer                          | Low priority sitemap       | —                                       |
| Verify           | Tool               | Minimal                  | Noindex where appropriate       | robots tuned               | —                                       |

---

## 3. Findings register

| ID             | Route / family            | Issue                                                           | Evidence                                                                 | Sev | User impact                            | Business impact               | Recommendation                                                 | Status                               |
| -------------- | ------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------ | --- | -------------------------------------- | ----------------------------- | -------------------------------------------------------------- | ------------------------------------ |
| **PX-PUB-001** | Industries (18 Track 1)   | Inconsistent visual/SEO template vs Track 2                     | Only 6/24 use `buildIndustryMetadata`; Track 1 simpler stack             | M   | Uneven trust on long-tail sectors      | Uneven SERP/canonical quality | Roll `buildIndustryMetadata` to all sectors                    | **Partial** (4 supplemental done P2) |
| **PX-PUB-002** | `/industries` hub         | Hub grid omitted 4 sectors until P2                             | Orphans in sitemap only                                                  | M   | Discoverability gap                    | Long-tail SEO                 | Specialist row + tests                                         | **Done** (P2)                        |
| **PX-PUB-003** | `/` vs `(public)/*`       | Homepage duplicates chrome outside shared layout                | `app/page.tsx` inlines Navbar/Footer; `(public)/layout.tsx` wraps others | L   | Minor inconsistency if chrome diverges | Maintenance cost              | Optionally move home under `(public)` or shared `PublicChrome` | Open                                 |
| **PX-PUB-004** | `/`                       | Homepage wrapper was `div#main-content` not `main`              | `app/page.tsx`                                                           | M   | Skip-link / landmark                   | SEO/a11y audits               | Use `<main id="main-content">`                                 | **Done** (this pass)                 |
| **PX-PUB-005** | Industry hub              | Heavy inline styles on hub only                                 | `industries/page.tsx` `style={` count                                    | L   | Harder theming                         | Design debt                   | Migrate to tokens like Track 2 sections                        | Open                                 |
| **PX-PUB-006** | Industry Track 1          | `IndustryCrossLinks` shows 5 slugs not full set                 | `industry-page-data.ts`                                                  | L   | Weaker cross-navigation on Track 1     | Internal linking              | Extend featured set or link to hub band                        | Open                                 |
| **PX-PUB-007** | Courses (dynamic)         | Cannot UX-audit each slug without DB                            | Many slugs from `getPublishedCourseSlugsFromDatabase`                    | —   | —                                      | —                             | Sample 5 published + 1 free + 1 CEC in manual QA               | Not inspected (visual)               |
| **PX-PUB-008** | `/professional-directory` | Indexing conditional on live flag                               | `robots` when not live                                                   | L   | Correct behaviour                      | —                             | Document in release checklist                                  | Open (documented)                    |
| **PX-PUB-009** | Success / checkin routes  | Correctly noindex                                               | payment-success, roadshow checkin, etc.                                  | —   | —                                      | —                             | No change                                                      | Verified in code                     |
| **PX-PUB-010** | Role guides               | Unpublishable guides stay out of search                         | `isAuthorityPagePublishable` banner                                      | L   | Preview confusion if mis-linked        | Quality                       | Keep admin publish gate                                        | Verified                             |
| **PX-PUB-011** | Mobile public nav         | Training menu added P1; long mobile scroll on industry dark hub | `PublicNavbar`, `MobileNav`                                              | M   | Wayfinding on small screens            | Conversion                    | Sticky CTA audit on pricing/CCW                                | Not browser-tested                   |
| **PX-PUB-012** | `/ai-website`             | Separate CSS bundle                                             | `ai-website.css`                                                         | L   | Style isolation                        | —                             | Keep isolated; don’t merge blindly                             | Noted                                |
| **PX-PUB-013** | Catalogue → course        | Strong schema; legacy body strip                                | `stripLegacyPurchaseCta`                                                 | —   | —                                      | —                             | Monitor CMS imports                                            | Verified in code                     |
| **PX-PUB-014** | Internal linking P2       | Role ↔ industry bridges                                         | `industry-role-bridge.ts`                                                | —   | Better journeys                        | SEO paths                     | Maintain mappings                                              | **Done** (P2)                        |
| **PX-PUB-015** | Loading/error             | Course `notFound()` when unpublished                            | `[slug]/page.tsx`                                                        | L   | 404 clarity                            | —                             | Branded not-found pass on public routes                        | Open                                 |

---

## 4. Prioritised implementation roadmap

| Priority | Item                                                           | Effort         | Dependency                    |
| -------- | -------------------------------------------------------------- | -------------- | ----------------------------- |
| P0       | Manual visual QA sample (§6)                                   | 1–2 days human | Staging/prod URL              |
| P1       | `buildIndustryMetadata` on remaining 18 industry pages         | S              | None                          |
| P1       | Industry hub inline styles → design tokens                     | M              | Design sign-off               |
| P2       | Unify homepage chrome with `(public)/layout` or shared wrapper | M              | Regression test home sections |
| P2       | Branded public 404 / error boundaries                          | S              | —                             |
| P3       | Widen `IndustryCrossLinks` or auto hub link on Track 1         | S              | SEO review                    |
| P3       | Mobile sticky CTA review on `/pricing`, `/ccw-training`        | S              | Browser QA                    |

---

## 5. Shared-template fixes already shipped (prior phases)

- P1 commercial navigation (`TrainingMenu`, pricing paths).
- P2 industry IA (hub supplemental sectors, discovery footer, breadcrumbs JSON-LD).
- P3 learner home interaction tokens (out of public scope but referenced for polish standard).

---

## 6. Recommended manual QA sample (not run here)

1. `/` — hero, training menu, featured courses, FAQ, mobile.
2. `/courses` + 2 published course slugs (paid + free).
3. `/pricing`, `/ccw-training`, `/pathways`, `/role-guides`, `/industries`, `/industries/healthcare`.
4. `/events/ccw-roadshow`, `/calendar`.
5. `/contact` form + error state.
6. Reduced motion + keyboard: focus order on navbar and course CTA.

Record results in `docs/evidence/` when run.

---

## 7. Verification (automated, this pass)

```bash
npm run test:unit -- src/lib/marketing/public-route-inventory.test.ts
npm run test:unit -- src/lib/seo/sitemap-real-pages.test.ts
npm run test:unit -- src/lib/marketing/industry-information-architecture.test.ts
```

---

## 8. Pages / URLs not inspected (explicit)

- **Each published course slug** (dynamic count from DB at runtime).
- **Each pathway slug**, **job id**, **research slug**, **calendar id**, **designation slug**, **start-smart slug**, **submit type** (beyond route file existence).
- **All 85 non-public app routes** (dashboard, admin, auth, coaching portal).
- **Live production content** (copy, images, video) — source review only.
- **Full 182-page manual walk** — not performed.
