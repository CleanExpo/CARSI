# PX-P1-03 — Learner contextual navigation & empty states

## Problem

Pathway and team sidebar links appeared only **after** `/api/lms/pathways/me/progress` and `/api/lms/teams/me` succeeded. Silent omission read as a broken nav.

## Solution

- **`LearnerContextualNavBlock`** — always renders a **Learning tools** section when loading, explaining, entitled, or in error.
- **Entitlement logic unchanged** — links to `/dashboard/team` and pathway tracker still require API confirmation (or active deep-link route).
- **Explainers** (no restricted data) when access is `none`.
- **Loading** — `aria-busy` + spinner copy.
- **Error** — retry + link to My Learning; deep-linked routes keep nav items.

## APIs (unchanged)

| Endpoint | Granted signal |
|----------|----------------|
| `GET /api/lms/teams/me` | `team` object |
| `GET /api/lms/pathways/me/progress` | any `course.enrolled === true` in a pathway |

## State matrix

See final report in PX-P1-03 delivery comment; pure rules in `src/lib/learner-contextual-nav.ts`.

## Files

- `src/hooks/useLearnerContextualNavEntitlements.ts`
- `src/components/layout/LearnerContextualNavBlock.tsx`
- `src/lib/learner-contextual-nav.ts`
- Wired in `LMSContextPanel.tsx`, `DashboardMobileNav.tsx`