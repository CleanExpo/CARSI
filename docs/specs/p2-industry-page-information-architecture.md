# P2 — Industry page information architecture and content experience

**Status:** Implemented (hub discovery, cross-links, breadcrumbs, metadata for supplemental sectors).  
**URLs preserved:** All existing `/industries/*` and `/role-guides/*` paths unchanged.

## 1. Page inventory

### Industry hub and sector pages (24)

| Slug | Hub grid | Track / pattern | Canonical metadata |
| --- | --- | --- | --- |
| `aged-care` | Primary | Track 2 (`buildIndustryMetadata`, proof pack stack) | Yes |
| `caravan-parks` | Primary | Track 1 (hero + recommended courses) | Manual |
| `childcare` | Primary | Track 1 | Manual |
| `commercial-cleaning` | Primary | Track 2 | Yes |
| `construction` | Primary | Track 1 | Manual |
| `data-centres` | **Supplemental** | Track 1 | **Yes (this change)** |
| `education` | Primary | Track 1 | Manual |
| `emergency-management` | Primary | Track 1 | Manual |
| `facility-management` | Primary | Track 2 | Yes |
| `food-processing` | **Supplemental** | Track 1 | **Yes (this change)** |
| `government-defence` | Primary | Track 2 | Yes |
| `gyms-fitness` | Primary | Track 1 | Manual |
| `healthcare` | Primary | Track 2 | Yes |
| `hospitality` | Primary | Track 2 | Yes |
| `insurance` | Primary | Track 1 | Manual |
| `mining` | Primary | Track 1 | Manual |
| `museums-cultural` | **Supplemental** | Track 1 | **Yes (this change)** |
| `ndis-disability` | Primary | Track 1 | Manual |
| `plumbing-trades` | Primary | Track 1 | Manual |
| `property-management` | Primary | Track 1 | Manual |
| `real-estate` | Primary | Track 1 | Manual |
| `retail` | Primary | Track 1 | Manual |
| `strata` | Primary | Track 1 | Manual |
| `transport-logistics` | **Supplemental** | Track 1 | **Yes (this change)** |

Hub: `/industries` — **20 primary cards** + **4 specialist sectors** (formerly sitemap-only orphans).

### Role guides (6 + hub)

| Slug | Path | Intent |
| --- | --- | --- |
| Hub | `/role-guides` | Job-title discovery, pathfinder, grid |
| `nsw-builders` | `/role-guides/nsw-builders` | Builders — licensing / scope context |
| `insurance-claims-staff` | `/role-guides/insurance-claims-staff` | Claims — assessment vocabulary |
| `facility-managers` | `/role-guides/facility-managers` | FM contracts and site evidence |
| `healthcare-facilities` | `/role-guides/healthcare-facilities` | Clinical / care settings |
| `property-and-strata-managers` | `/role-guides/property-and-strata-managers` | Portfolio and body corporate |
| `commercial-cleaning-contractors` | `/role-guides/commercial-cleaning-contractors` | Cleaning contractor upskill |

## 2. Duplication and overlap analysis

**Do not merge (distinct search intent):**

- **Industry sector** pages — damage types, site pressures, course mixes by vertical.
- **Role guides** — job responsibilities, sourced claims, live course bundles per audience.

**Related but overlapping verticals (keep separate URLs):**

- `property-management`, `real-estate`, `strata` — shared role bridge to `property-and-strata-managers`; different buyer language and SERP queries.
- `aged-care` + `healthcare` — both bridge to `healthcare-facilities` for role intent; sector pages remain separate for facility type.

**Structural duplication:**

- Track 1 vs Track 2 component stacks on industry pages (hero → why → courses → FAQ → CTA). Track 2 adds evidence/proof/cross-links on six sectors; not merged in this pass.
- `IndustryCrossLinks` still features **five** slugs (`industry-page-data.ts`) — intentional teaser, not full hub mirror.

## 3. Proposed information hierarchy

```mermaid
flowchart TD
  home[Home]
  indHub["/industries hub"]
  indSec["/industries/:sector"]
  roleHub["/role-guides hub"]
  role["/role-guides/:role"]
  pathways["/pathways"]
  courses["/courses"]

  home --> indHub
  home --> roleHub
  indHub --> indSec
  indHub --> roleHub
  roleHub --> role
  indSec --> role
  role --> indSec
  indSec --> pathways
  indSec --> courses
  role --> courses
  role --> pathways
```

**User journey:** Industry → (optional) role guide → courses/pathways — implemented via `IndustryDiscoveryFooter` and `industry-role-bridge.ts`.

## 4. Implemented changes

| Change | Rationale |
| --- | --- |
| `industry-hub-supplemental.ts` + hub section | Surfaces four indexed sectors without crowding the primary grid |
| `IndustryDiscoveryFooter` + `IndustryPageLayout` `slug` | Breadcrumbs (visual + JSON-LD), pathways, catalogue, mapped role guide on all 24 sector pages |
| `industry-role-bridge.ts` | Curated industry ↔ role links — no URL merges |
| `IndustriesHubRoleBridge` on hub | Sector → job-title discovery |
| `RoleGuidesHubIndustriesBridge` + `RoleGuideIndustryLinks` | Role → sector discovery |
| `buildIndustryMetadata` on four supplemental pages | Absolute canonical URLs aligned with sitemap |
| Hub metadata count + canonical | Reflects 24 sectors; absolute canonical for `/industries` |
| `industry-information-architecture.test.ts` | Guards hub coverage, layout slugs, bridges |

**Not done (documented follow-up):**

- Rolling `buildIndustryMetadata` to remaining 18 Track 1 pages (low risk, mechanical).
- Expanding `IndustryCrossLinks` beyond five featured sectors.
- Merging property/strata/real-estate pages (requires SEO sign-off).

## 5. SEO considerations

- **Canonicals:** Supplemental four pages now use `${siteUrl}/industries/<slug>` via `buildIndustryMetadata`.
- **Breadcrumbs:** JSON-LD on hub + every sector footer; role guides already had breadcrumbs.
- **No redirects** added; no content removed.
- **Internal linking:** New bidirectional bridges strengthen crawl paths between hubs and mapped pairs only.

## 6. Verification

Automated:

```bash
npx vitest run src/lib/marketing/industry-information-architecture.test.ts
npx vitest run src/lib/marketing/industry-faq-licence.test.ts
npx vitest run src/lib/marketing/industry-tracks.test.ts
```

Manual (recommended):

- `/industries` — primary grid, specialist row, role band, CTAs.
- `/industries/data-centres` — footer breadcrumbs, no role card (unmapped), pathways + courses.
- `/industries/healthcare` — footer includes healthcare-facilities role card.
- `/role-guides` — industry sector band.
- `/role-guides/property-and-strata-managers` — sector chips for strata / property-management / real-estate.
- Mobile: discovery footer 1-column layout.

## 7. Regression results

Run vitest commands above in CI/local before merge; record PASS/FAIL in PR description.