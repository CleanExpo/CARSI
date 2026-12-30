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
      back from people who have already finished. Release a hold on its own: `check:cec` refuses a
      new approval of the same course, in the same change or a later one, until the hold is live.
      A course on hold no longer counts as approved, so `npm run check:iicrc-scope` then lists every
      mention of the IICRC in its description and lessons. Reword each one in the same change, and
      run it again until it lists none. The course page itself keeps its credit notice until the end
      date, then drops it with no further change. A stored copy of the page can show it to the first
      visitor after that.

### What `check:cec` refuses, and when

It runs on the pull request, on the merged commit, and again in the release job just before anything
is sent to DigitalOcean, including when a release is retried by hand. Each time it uses that moment's
date and compares the register with every one learners may have been served, not only the one that is
live: after a rollback the live site is an older build, without the holds and approvals released since.
That includes a build started by hand from outside main, which the record of releases shows and main
does not. If such a build gave learners an approval that main lacks, add that approval to the register.
The pull request cannot see such a build once it is no longer live, so it may refuse an approval that
fills a gap between two others or is already an earlier period: Phill decides then.
If the two overlap for one course, no register can hold both and every release is refused: Phill
decides what those learners keep.

- A build that is still on its way counts as one learners may be served, never as proof of what they
  have been given. A hold or an approval counts as given only once its build has been live. Until that
  build has finished or failed, the release job refuses even going back to the date that is live now.
  The pull request cannot see it, so do not merge while a release is still running.
- An approval whose release failed excuses nothing. A corrected version of it is checked as a new one.
- An earlier period that no release has ever given learners is refused, because people who finished then
  were told they had no credit. A current approval may be recorded after its start date: the IICRC's
  letter always comes later. Check that date against the letter.
- An earlier period holds only `approvedHours`, `approvedAt`, `expiresAt`, `iicrcReference`,
  `evidence` and, if wanted, `note`. A whole entry pasted in is refused.

- An end date brought forward must be at least 24 hours away each time. A hold that is still days
  away does not stop unrelated releases. Once it is under 24 hours away, or past, and not yet live,
  every release is refused until the hold is corrected.
- After merging a hold, confirm `/api/health` reports the merged commit before the end date.

**If the release of a hold failed or is late.** Change `expiresAt` in `priorPeriods` to a date a few
days ahead, no later than the approval's original end, or take the hold back by restoring the entry as
it was. A later date is accepted only when the record of releases shows the earlier one was never
live. The same goes for any other correction to an approval. On a pull request that record is GitHub's
list of releases; at release it is DigitalOcean's own list, which decides. If the record cannot be
read, or does not go back far enough, nothing is proven and the change is refused.

**If DigitalOcean's list no longer goes back far enough.** Nothing can be shown to have never been
live, so keep every approval that main has ever held for the course as it is recorded. That needs no
record and is always allowed, and so is bringing a running approval's end forward to a date a few
days ahead. Only a change that takes back or corrects an old approval needs the list. If one is ever
needed after the list has been cut short, stop: Phill decides, from GitHub's list of releases.

**If a correction failed to release and the live site has the earlier date.** Restore exactly the date
that is live. Once that release has failed this is always allowed, even with less than 24 hours to go or
after the date has passed.

**If another deployment goes live during the check.** The release job stops before sending anything and
says so. Run the release again: it then compares with what is live by that time.

**If the live site cannot be read.** The register is compared with everything main has held, and a
warning says so. A fix that leaves the register alone passes unless an end date on it is under 24
hours away or past; then the record of releases has to show that the date was live.

**On a work machine** the live site is not asked, so a valid correction is refused there. Run
`npm run check:cec -- --live`, or let the pull request check it.

### Undoing a release

Roll back the code only and keep `data/seed/cec-approvals.json` as it is. A revert that also takes back
an approval or a renewal is refused by `check:cec` unless the record of releases proves it was never
live. Matching the live site is not proof: after a rollback the live register lacks what learners
were given in between. Restoring an older build in DigitalOcean brings back that build's
register too, so put the current one live again as soon as the fault is fixed.

If the older build is from before a hold, learners are being given credit again. If the hold's end
date is still more than 24 hours away, releasing the current version again is enough. If it is closer
than that, or has passed, stop: some learners were refused credit and others were given it, and no new
date is right for both. `check:cec` refuses every date except the one that is live now, which changes
nothing for anyone; use that if the site needs a fix in the meantime. Phill decides what each group
keeps, and that decision goes through a reviewed change.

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
