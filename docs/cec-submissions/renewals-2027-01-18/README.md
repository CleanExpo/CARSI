# IICRC CEC renewal packs — 16 approvals expiring 18/01/2027

**Prepared:** 02/11/2026 (77 days before expiry) · **Decision:** DECISIONS #33 · **Generator:**
`scripts/generate-cec-submission.ts`, which now writes a _renewal_ pack for any course already
approved in `data/seed/cec-approvals.json`.

**Nothing here has been sent.** Submitting to `CECCourse@iicrcnet.org` is founder-only. If a
renewal is not approved by 18/01/2027, the site stops showing CEC hours for that course
automatically (`npm run check:cec` is fail-closed on `expiresAt`). Nothing has to be switched off
by hand.

## What is filled, and what still needs you

The repo holds no lesson content for these 16 courses; only the live database has it. So each
pack's summary and curriculum outline were copied from the course's **live page on
carsi.com.au** (CARSI's own published wording) on 02/11/2026.

| Packs | State                                                                                                                                                                                                                                                      | What you need to do                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 12    | Summary and module outline filled from the live page                                                                                                                                                                                                       | Instructor is named (Phill McGurk, DECISIONS #36). Review the flags below.                                                                                                                                                                                                                                                                                                                                                          |
| 4     | **The live page returned "Course Not Found"**: `introduction-to-drying-techniques-and-equipment`, `introduction-to-mould-identification-and-remediation`, `introduction-to-porous-materials-drying`, `introduction-to-psychrometry-and-the-drying-process` | First check these courses still exist and are published. They hold a CEC approval but may be unpublished or renamed. If they are live, supply the summary and outline (or ask Rana for an LMS export). If they are retired, don't renew them. **Phill decided 2 November 2026 to renew all 4 (DECISIONS #37):** Rana locates them in the production database (preflight query below) so their summaries and outlines can be filled. |

## Flags to review before you send

Resolved in the packs on 26/11/2026 (the live course pages still carry the original text; fix them
in the live database so the page and the pack agree):

- **`introduction-to-odour-control-and-removal-techniques`:** the stray live-site heading
  "SECTION 2: SMOKE AND SOOT DAMAGE COURSES" is removed from the pack's module list.
- **`introduction-to-structural-drying-concepts`:** a stray "WHAT YOU WILL LEARN" heading is
  removed from the module list ("What you learnt" was already kept once).
- **`introduction-to-applied-structural-drying`:** the summary no longer says records "meet IICRC
  and insurance requirements"; it now says "meet insurer and client reporting requirements".

Still open:

- **`introduction-to-psychrometry-and-the-drying-process`:** no summary or outline ("TBC — founder
  to supply learning objectives"). It is one of the 4 courses not found on the live site; see below.
- **Supporting documentation (section 7 of every pack)** lists a curriculum export, a sample
  certificate and an assessment outline. None is attached yet. Attach them, or remove the lines,
  before sending.
- **Provider name: RESOLVED 29/11/2026 (DECISIONS #56).** The IICRC CEC Provider Directory
  (https://iicrccecevents.org/, checked 26/11/2026) lists CARSI as **"CLEANING AND RESTORATION
  SCIENCE INSTITUTE (CARSI)"**, contact Phill McGurk, support@carsi.com.au, websites
  `carsi.com.au/courses` and `carsi.com.au/restoration-courses`, divisions Hard Surface, Textile,
  Restoration, Inspection and Business Skills. Every pack now names that provider and states the
  directory listing. Still to check by hand: that `carsi.com.au/restoration-courses` resolves.
- **The directory listing is verified** and is back in every pack (section 1, "Standing").
- **Not yet checked against the IICRC's published renewal requirements.** Neither iicrc.org nor
  iicrccecevents.org publishes the course approval or renewal rules for providers (read
  26/11/2026). Ask the IICRC (`IICRC4U@iicrcnet.org`, the instructors and schools helpdesk on
  iicrc.org) what a renewal must contain and whether `CECCourse@iicrcnet.org` is still the
  address.
- Several summaries say the content is "aligned with the IICRC S500 standard". Citing a standard
  nominatively like this is allowed.
- **Instructor:** Philip (Phill) McGurk in every pack (DECISIONS #36, #58): the certificate signs
  "Philip McGurk" and the IICRC record says "Phill McGurk", so the packs carry both.

## Send plan (founder 29/11/2026, DECISIONS #57)

Two emails, so a delay on the 4 missing courses cannot put the other 12 at risk before 18/01/2027.

**Batch A: send first (12 packs).** advanced-drying-equipment-and-methods, applied-structural-drying,
basic-carpet-cleaning-and-drying, odour-control-and-removal-techniques,
safety-procedures-for-water-damage-work, structural-drying-concepts,
using-personal-protective-equipment, water-damage-estimating, water-damage-in-commercial-buildings,
water-damage-principles, water-damage-restoration, water-extraction-methods (all `introduction-to-…`).

**Batch B: follow when Rana has located them (4 packs).** drying-techniques-and-equipment,
mould-identification-and-remediation, porous-materials-drying, psychrometry-and-the-drying-process.
Their live pages returned "Course Not Found"; psychrometry has no summary or outline at all.

**Before batch A goes:**

1. The IICRC helpdesk has answered `iicrc-helpdesk-email.md` (what a renewal must include, and the
   right address), and the packs are checked against that answer.
2. Supporting documentation (section 7) is attached or the lines removed:
   - **Sample certificate: not attached (founder 29/11/2026, DECISIONS #58).** The certificate keeps
     its current wording, so it is not sent with the renewals and the packs no longer list it.
   - **Curriculum export and assessment outline:** the repository holds no lessons or quizzes for
     these 16 courses (`data/seed/courses-catalog.json` has `modules: []`); only the live database
     does. Needs an LMS export from Rana per course: module and lesson titles, and the quiz (number
     of questions, pass mark). Request for Rana: `rana-request.md`.

## Send checklist (per course)

- [x] Instructor named (section 5)
- [ ] Summary and outline read and correct
- [ ] Sent to `CECCourse@iicrcnet.org` (date: ____)
- [ ] IICRC renewal confirmed, then recorded in `data/seed/cec-approvals.json` (ask an agent;
      `npm run check:cec` validates it). Never overwrite the old dates: copy the old
      `approvedHours`, `approvedAt`, `expiresAt` and `iicrcReference` into `priorPeriods` first,
      then set the new ones. Learners' past credit is read from those old dates.
      Never add an approval older than the first one recorded: certificates from before it keep its
      hours, and `check:cec` refuses the change.
      To put credit on hold instead: copy the old window into `priorPeriods` and there bring only its
      `expiresAt` forward, to a date a few days ahead. On the entry itself set `status` to
      `not_submitted` and `approvedHours` to null, remove its dates and reference, and set the
      course's `cecHours` to 0 in `courses-catalog.json` if it is above 0. Never use today or an
      earlier date: an approval ends at 00:00 UTC (10:00 am in Brisbane), so that would take credit
      back from people who have already finished. `check:cec` needs at least 24 hours, and checks
      again at release.
      **Limit of that check.** After merging a hold, confirm `/api/health` reports the merged commit
      before the end date. The end date must still be at least 24 hours away when a release starts.
      If the release failed or is late, nothing else can be released until the hold is corrected:
      move `expiresAt` in `priorPeriods` to a date a few days ahead, no later than the approval's
      original end date, or take the hold back by restoring the entry as it was. `check:cec` allows
      this only while the live site still runs the register from before the hold. Once a hold is
      live, its end date cannot be moved later. The correction needs the live site to be readable; if
      it is not, the check refuses the correction but only warns about anything else, so that a fix
      for a site that is down is never blocked. Do not release anything with a passed end date while
      the site is down.
      **Undoing a release.** Revert the code only and keep `data/seed/cec-approvals.json` as it is. A
      revert that also takes back a renewal or a hold is refused by `check:cec`. Restoring an older
      build in DigitalOcean brings back that build's register too, so put the current one live again
      as soon as the fault is fixed. If the older build is from before a hold, learners are being
      given credit again, so the hold needs a new date as above.

## For Rana: locate the 4 courses not found on the live site (read-only)

```sql
SELECT slug, title, status, is_published
FROM lms_courses
WHERE slug ILIKE '%drying-techniques%' OR slug ILIKE '%mould-identification%'
   OR slug ILIKE '%porous-materials%' OR slug ILIKE '%psychrometry%'
   OR title ILIKE '%psychrometry%' OR title ILIKE '%porous%';
```

Send Phill the rows (slug, title, status). If a course exists but is unpublished, its curriculum can be
exported for the pack; do not publish it as part of the renewal.
