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
      `approvedHours`, `approvedAt`, `expiresAt`, `iicrcReference` and `evidence` into `priorPeriods` first,
      then set the new ones, with the new approval's own reference and evidence. Learners' past
      credit is read from those old dates.
      Never add an approval older than one already recorded, in front of it or in a gap between two:
      it would change what certificates say for people who finished then. `check:cec` refuses it, and
      Phill decides.
- [ ] To put credit on hold instead: copy the old window into `priorPeriods` and there bring only its
      `expiresAt` forward, to a date a few days ahead. On the entry itself set `status` to
      `not_submitted` and `approvedHours` to null, remove its dates and reference, and set the
      course's `cecHours` to 0 in `courses-catalog.json` if it is above 0. Never use today or an
      earlier date: an approval ends at 00:00 UTC (10:00 am in Brisbane), so that would take credit
      back from people who have already finished. Release a hold on its own, and confirm it
      is live before recording a new approval of the same course.
      A course on hold no longer counts as approved, so `npm run check:iicrc-scope` then lists every
      mention of the IICRC in its description and lessons. Reword each one in the same change, and
      run it again until it lists none. The course page itself keeps its credit notice until the end
      date, then drops it with no further change. A stored copy of the page can show it to the first
      visitor after that.

### What `check:cec` refuses, and when

It runs on the pull request and again on the merged commit. Each time it uses that moment's date and
compares the register with the one on main; on the merged commit it also compares it with the one that
is live. These pass:

- the same approvals as before;
- an approval's end brought forward to a date at least 24 hours away;
- one new current approval, newer than any on record and still running, with its own reference and no
  more hours than the course is long. It may be recorded after its start date, because the IICRC's
  letter always comes later. Check that date against the letter.

Everything else is refused. In particular, an earlier period that was never on the register is refused,
because people who finished then were told they had no credit.

**When something else is needed, Phill decides.** The check never works out for itself that an old
approval did not count, for example because a release failed. The usual case is a hold whose release
failed or was late, so its date passed before learners saw it. Phill decides what those learners
keep. An agent then records that decision in `data/seed/cec-approval-decisions.json`, in the same
pull request as the correction:

- `slug`, `decidedBy`, `decidedOn` (YYYY-MM-DD) and `reason`;
- `approvals`: every approval the course is to hold afterwards, oldest first, each with `approvedHours`,
  `approvedAt`, `expiresAt` and `iicrcReference`.

Add it at the end of the list: only a course's last decision counts. Changing the start, hours or
reference of an approval on the original list also removes the credit it gives certificates from before
it began, so say so when asking Phill. Changing only its end does not.

It allows exactly that result, for 14 days, and the check prints a warning that names the course. Phill
reads it before merging. An agent never writes one without Phill's own words.

**What the check cannot see**

- After merging a hold, confirm `/api/health` reports the merged commit before the end date. If a
  release is retried by hand later, the dates are not checked again.
- When the live site cannot be read, only main is compared, with a warning, so that a fix for a site
  that is down is never blocked.

### Undoing a release

Roll back the code only and keep `data/seed/cec-approvals.json` as it is. Restoring an older build in
DigitalOcean brings back that build's register too, so put the current one live again as soon as the
fault is fixed. If the older build is from before a hold and the hold's date has passed, some learners
were refused credit and others were given it. The next release is refused until Phill decides what each
group keeps.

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
