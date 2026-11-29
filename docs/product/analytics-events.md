# Analytics events (Phase 5)

Stable `data-carsi-event` names. Clicks are collected app-wide by `CarsiProductEventCollector` in `app/layout.tsx`, sending to **GA4** (`gtag`) and **PostHog** (when `NEXT_PUBLIC_POSTHOG_KEY` is set) **only after cookie consent (GP-731)**. Event names and params (`carsi_context`, `link_path`) are on the same allow-list as funnel events in `src/lib/analytics/consent.ts`.

| Event                  | When                              | `data-carsi-context` example                         |
| ---------------------- | --------------------------------- | ---------------------------------------------------- |
| `course_cta`           | Role guide start-here or catalogue card | `role-guide:commercial-cleaning-contractors:start-1`, `catalogue:water-damage-restoration-fundamentals` |
| `course_cta`           | Learner home / course shell smart journey | `learner-journey:interactive:{nudgeId}`, `learner-journey:skill-gap:{id}`, `learner-journey:pathway:{slug}` |
| `course_cta`           | Public interactive learning hub     | `interactive-hub:start:{experienceId}`, `interactive-hub:course:{slug}`, `interactive-hub:open-dashboard` |
| `coaching_cta`         | Coaching / CCW secondary card     | `role-guide:nsw-builders`                            |
| `role_guide_start`     | Role-guides hub page view (once per mount) | `hub` — `RoleGuideHubViewTracker` on `/role-guides` |
| `marketing_pack_build` | Pack build button                 | `coaching-marketing`                                 |
| `employer_trust_cta`   | Employer / manager trust card     | `role-guide:nsw-builders:employer-2`                 |

Constants: `src/lib/analytics/carsi-events.ts`.
