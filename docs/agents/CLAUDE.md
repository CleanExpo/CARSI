**Read [`../governance/GOAL.md`](../governance/GOAL.md) first** — then [`../governance/DECISIONS.md`](../governance/DECISIONS.md), then [`../governance/BACKLOG.md`](../governance/BACKLOG.md). They are the objective
function, the founder queue and the single work queue. All work comes from the top of the
backlog; discoveries go to its bottom, not into the running session. [`../governance/ENGINE.md`](../governance/ENGINE.md) describes how
a session starts and what only Phill may do.

<!-- Unite-Hub (CleanExpo/Unite-Hub) held the cross-repo portfolio registry; decommissioned 2026-06-20. No active replacement registry is wired here. -->

## Identity (SSOT)

**Canonical name:** CARSI
**Aliases:** "Online Training LMS"
**Canonical local path:** `D:$canon`
**GitHub:** `CleanExpo/CARSI`

> Registry: previously `D:\Unite-Hub\.portfolio\PORTFOLIO.yaml` (single source of truth); Unite-Hub decommissioned 2026-06-20, no active replacement wired here.

---

# CLAUDE.md

Project-specific guidance for CARSI.

## Compound Engineering loop

Autonomous and semi-autonomous work follows the continuous ship loop in
`docs/agent-framework/COMPOUND_ENGINEERING_LOOP.md` (Plan → Work → Review →
Compound → Kanban movement). Every code-modifying pass must pass the
`docs/agent-framework/CARSI_VERIFICATION_GATE.md` checklist, and `npm run
type-check` is mandatory before any pass is marked Done.

**Quality claims use the estate claim grammar.** "AAA" is a rung against a named bar, never an
adjective — an unqualified `AAA` / `AAA+` is `[UNCONFIRMED]`. Doctrine:
`~/.claude/skills/waterline/references/estate.md`. This line adds no gate and changes no
existing one; CARSI's gates remain the verification-gate checklist above.

**A guard's silence is not a pass.** Before quoting any check as evidence, confirm it can fail —
plant the bad input and watch it exit non-zero. On 2026-08-19 three licence guards were exiting 0
having scanned nothing (PR #680), and a `find` whose pattern could not match a file that existed
was read as that file's absence. Prefer the `pathToFileURL(process.argv[1]).href` idiom for CLI
detection; the bare `file://` + argv concat breaks on any path needing percent-encoding, and this
checkout's path contains a space.

## Course production — Australian-produced (MUST)

**Every CARSI course, module, lesson, quiz, trailer and piece of course marketing is
Australian-produced. This is non-negotiable.** CARSI operates in the Australian market:
Australian English spelling (odour, colour, metre, mould, licence/practise, -ise), Australian
power (**230 V / 50 Hz, 10 A GPO, RCD/safety switch, AS/NZS** — never 115 V / US 15 A circuits),
**metric units** (metres, m², litres, m³/h — imperial only in parentheses), products **available
in Australia** in 240 V form (with a dated availability check), **AS/NZS + Safe Work Australia**
standards (IICRC framed in the AU context), and **AUD** pricing. US/UK spelling, voltages, or
US-only products are defects — fix before publish. Full standard + checklist:
`.claude/skills/carsi-course-production/SKILL.md` (invoke it for any course work).
**Every course also covers New Zealand** (founder 2026-11-02, DECISIONS #35): where NZ law,
regulators or thresholds differ (HSWA 2015, WorkSafe NZ, NZ WES, EPA NZ), state the NZ position
alongside the Australian one, verified against a primary NZ source. No US framing.

## IICRC CEC terminology — licence-critical (MUST)

**CARSI is an IICRC Approved CEC Provider (the IICRC's own term, GP-704). It does not deliver
IICRC courses or certification.** In any public, marketing, SEO, schema, email or in-app copy,
take the wording from `src/lib/iicrc/approved-wording.ts` and never retype it. A single class is
"approved for IICRC CECs" only when it is listed in `data/seed/cec-approvals.json`. **Never** call
CARSI or a course "accredited" in connection with the IICRC or CECs, in any form; the guard
`src/lib/iicrc/approved-provider-wording.test.tsx` fails the build on the retired wording.
**Never** write copy implying CARSI delivers "IICRC courses", "IICRC certification course(s)",
"IICRC-certified course(s)", or "get IICRC certified with CARSI".

**CARSI designation rule (founder 2026-07-10 — MUST).** CARSI issues its OWN credentials — the
**CARSI Southern Hemisphere Restoration Designations** (e.g. "CARSI Water Restoration Practitioner",
"CARSI Mould Remediation Practitioner") — the way the RIA issues its own designations rather than
teaching IICRC's. CARSI courses are therefore **never** branded with IICRC Registered-Training-School
discipline **designations/acronyms** (WRT/ASD/AMRT/FSRT/CCT/TCST) and **never** described as
"[discipline]-aligned". Set `iicrcDiscipline: null` and carry the credential in `meta.designation`.
You MAY still _reference_ an IICRC discipline/certification third-person (e.g. "FSRT is an IICRC
certification covering…", a student's own recert / member number / CEC tracking), and you MAY cite an
IICRC S-standard **nominatively** ("aligned to ANSI/IICRC S500") — only using an IICRC discipline
acronym to name/brand a CARSI course is banned. The dual value stays: a CARSI designation that **also
earns IICRC CECs**. IICRC certification is obtained only through IICRC-approved schools and
examinations — CARSI courses earn CECs toward maintaining an existing IICRC certification. Selling
CARSI as delivering IICRC certification
can cost the licence to sell courses — treat it as a release blocker. Enforced by
`npm run check:iicrc-terminology`.

**CEC hours require per-course IICRC approval (founder directive 2026-07-09).** A course may only
show CEC hours (badge, filter, schema, marketing, video/infographic frames) after it has been
submitted to and approved by the IICRC — the founder confirms this per course. Every NEW course
MUST ship with `cecHours: 0` in `data/seed/courses-catalog.json` (the explicit "not CEC-approved"
opt-out; `resolveCecHours` then never derives a value from duration/prose/meta). Only the founder
flips a course to its approved hours. Never rely on the legacy duration-derived fallback for new
content — deriving a CEC claim for an unapproved course is a licence-critical defect.

## IICRC / CEC — root cause + enforcement (systemic, applies to every future course/project)

Two incidents recurred: (1) IICRC/S-standard/CEC framing templated onto courses that are **not**
IICRC-related (the CCW truckmount course), and (2) specific CEC-hour claims rendered for courses
the IICRC has not approved (22 of 25 catalogue courses, via duration inference). Both share one
root cause: **IICRC/CEC framing was fail-OPEN — present by default and removed by exception.** The
standing fix inverts that to **fail-CLOSED — absent by default, added only by explicit approval:**

- **CEC is fail-closed.** `resolveCecHours` / `resolveCatalogCecHours` / `resolveLmsCourseCecHours`
  return CEC hours ONLY from the CEC approvals registry (`data/seed/cec-approvals.json` — the SSOT,
  one entry per IICRC-confirmed approval, validated by `npm run check:cec`) or an explicit,
  founder-set positive `cecHours`. There is no fallback to duration, prose, meta or
  reviewer/professional assignment (those branches were deleted 2026-07-09). Absence of an approval
  yields **no CEC**, never a derived one. Do not re-introduce any inference path. Submission packs
  for per-course approval: `npx tsx scripts/generate-cec-submission.ts <slug>`.
- **IICRC framing is opt-in per course.** Reference IICRC, an S-standard, or CEC hours only on a
  course that genuinely maps to an IICRC discipline. Non-restoration courses (vehicle/truckmount,
  floor-care, facilities/biosecurity, admin, product training) carry **no** IICRC/S-standard/CEC
  content; if a disclaimer is needed, write "not approved for IICRC CECs" (never an "accredited" form
  next to IICRC or CEC, nor "IICRC certification course", even when negated).
- **Two CI guards enforce this — do not weaken them.** `npm run check:iicrc-terminology` (narrow
  selling-phrase guard) and `npm run check:iicrc-compliance` (the backstop: scans all course-content
  and marketing surfaces — `data/seed`, `public/courses`, `docs/marketing`, `docs/content` — for
  stray IICRC placements, banned "IICRC-approved"/"certified with CARSI" phrasing, and unapproved
  CEC-hour claims). A specific CEC-hour claim only passes once the founder adds the slug to
  `CEC_APPROVED_SLUGS` in `scripts/check-iicrc-compliance.mjs`. Fix a false positive by tightening
  the rule's allow-list, never by disabling the rule.
- **No CCW brand in a CEC-approved course (founder 19/10/2026).** A course in `cec-approvals.json` carries no CCW name, logo, ccwonline.com.au link or CCW product name on any surface; CCW material belongs in CCW-CARSI training and marketing. Enforced by `npm run check:cec-course-brand`.

## Founder rulings, 14/12/2026 (Phill McGurk; Linear UNI-3996, UNI-3999)

- **Standard edition.** The water damage standard is cited as AS-IICRC S500:2025. Never S500:2021.
- **Hours and CECs.** One hour of learning earns one CEC. All 16 January 2027-expiry approvals are one-hour, one-CEC
  courses. Where a page shows 0.5 hours beside one CEC, explain and correct it course by course from evidence (approval
  record, measured learning time). Never fix it by editing the displayed number. (GP-834)
- **Renewals.** 12 published approvals expire 18/01/2027 and a pending request does not extend them. Renew those 12
  separately and first. Hold the 11/12 renewal PDF until the hours are proven. Submitting to the IICRC is Phill's action
  alone; agents never contact the IICRC. (GP-835, GP-812)
- **Credit claims.** Never state a credit quantity for a course that is not approved.
- **OH&S manual.** Written by a qualified training instructor CARSI paid for. It is a reference-only, non-registered,
  non-sanctioned manual, updated to December 2026, for yearly members only. Never describe it as accredited, approved,
  certified, endorsed or compliant. Nothing is built until Phill approves the marked draft. (GP-836)
- **Toolbox meetings.** At least 15, on OH&S regulations only, published after the manual is approved. A toolbox meeting
  is a workplace safety talk: never call it training, a course, or credit-earning. They sit in the yearly membership,
  with one open sample. (GP-837)
- **30-minute courses.** They may also be offered as toolbox meetings, but first establish which truly run 30 minutes
  (measured, not the displayed figure) and bring Phill the list. No course that carries a CEC goes under toolbox meetings
  without his say. (GP-838)
- **Direction.** Add real value to the paid yearly membership first, then advertise it.
- **Learners.** When paying learners are blocked, check and fix quietly: no learner contact, no names anywhere, fixes
  through the normal reviewed release path. (GP-827)
- **Goal.** CARSI becomes the best deliverer of IICRC CEC courses in the world.

## Standards claims — verify against the licensed source (MUST — 2026-07-15 incident)

A CARSI brand post nearly published "Search the IICRC S520 for the word 'hydroxyl' — it isn't
there. Not once. Neither is 'ozone'." It was **FALSE**: S520:2024 §9.1.7 "Ozone Gas and Other
Antimicrobial Devices" names both. The claim came from a **web scrape** ("grep found 0
occurrences"), self-tagged unverified, then promoted to a headline. CARSI's authority IS knowing
the standards — a false claim about a standard is a licence/credibility risk. Never again.

- **Source of truth = the owner's LICENSED store, never a web scrape.** Any claim about what a
  standard says/omits is verified against the transcribed section index (`lib/standards/s520-sections.ts`
  / `s500-sections.ts`, mirrored in RestoreAssist) and the owner's private full-text RAG. A
  scrape / trade-press paraphrase is NOT a basis for a published claim.
- **ABSENCE claims about a standard are BANNED.** You cannot prove "the standard never mentions X"
  from a table-of-contents index; absence needs full-text licensed verification. State what the
  standard DOES say.
- **Positive claims must cite a section that EXISTS** in the licensed index (a fabricated §14 is
  worse than the original error).
- **Run the pre-publish gate on any brand copy that names a standard**, before it publishes on ANY
  surface (blog, course, LinkedIn/social, email): `npm run verify:standards-claim -- "<copy>"`.
  It blocks the incident + common evasions (proven in `scripts/check-standards-claims.test.mjs`).
  It is a FILTER, not a guarantee — a regex cannot fully verify a standard's content, so a
  standards claim in brand copy is an L2/irreversible-reputation action that also requires **human
  sign-off** (autonomy-ladder), never an un-gated autonomous browser keystroke. The true structural
  fix — a single publish-egress interlock that fails closed on an uncited standards claim and reads
  a verification token the orchestrator cannot strip — is specced separately.

## IICRC standards IP + AI use — prohibited (MUST)

Per the IICRC's published AI Use Policy and copyright terms on its official standards store
(iicrc.gilmoreglobal.com), and its brand/trademark enforcement:

- **Never feed IICRC standard text into any AI tooling.** The IICRC prohibits entry of its
  standards and related intellectual property into any form of AI tool, and prohibits creating AI
  derivatives of its published and draft standards. This binds every CARSI content pipeline
  (course-asset-kit, AI course creation, prompt contexts, RAG/embedding corpora) — violation risks
  access suspension and legal action against the licence holder.
- **Never reproduce standard text beyond a brief, attributed reference.** Standards are
  copyright-protected and not printable ("printing limited to small sections for reference only").
  Courses may reference a standard nominatively ("aligned to ANSI/IICRC S500:2021") — never paste
  its sections, tables or procedures. The course-kit excerpt heuristic
  (`src/lib/course-kit/standards-excerpt.ts`, `scanCourseForStandardExcerpts`) flags suspected
  pasted standard text at scaffold time — treat a hit as a release blocker until cleared.
- **Never use IICRC logos or marks without written permission.** The "IICRC" wordmark is
  nominative-use only; logo rights attach to Certified Firms/Registrants under signed agreements,
  and the IICRC publicly enforces violations (its "Invalid Firms" list). CARSI currently uses no
  IICRC mark — keep it that way unless the founder holds written permission.

## Continual Learning

This repo emits signal to `.harness/learning/*.jsonl` for the weekly distillation routine (RA-1745). If you notice something the system should learn from, append a structured entry — do not stop work to reason about meta-rules. Schema and consumer per RA-1745.

## Sub-agent doctrine (persistent specialists)

Multi-round agent work follows the global `persistent-subagents` skill: keep ONE warm,
named specialist per domain per session and feed follow-ups via SendMessage resume —
never re-spawn for a second task in the same domain. The main thread coordinates only;
noisy collection (grep sweeps, web fan-outs, bulk reads) goes to throwaway children,
which return distilled verdicts. Standing specialist domains for this repo:
`course-content-carsi` (carsi-course-production rules still bind), `frontend-carsi-lms`, `ci-infra-carsi`. Name = `<type>-<durable-mission>`, frozen at spawn, must still be true on
resume #8. Retire a specialist near ~300k context with a written handoff; domain
change = fresh agent, always.

## Vendor routing — Codex is the only second-vendor engine (founder order 2026-11-21)

> **Interim founder ruling (Phill McGurk, 18 Dec 2026, repeated 19 Dec 2026):** until Codex is back on
> **Tue 22 Dec 2026 09:00 AEST**, Cursor is the second-vendor review lane. Use the `agent` CLI signed in as
> support@carsi.com.au only (never an API key, never the gmail Cursor account). Every Cursor pass records
> that Cursor ran it. From 22 Dec 09:00 the order below applies again in full. Rules 2 and 3 below are
> suspended until then.

Phill McGurk, 21 Nov 2026: Cursor is removed from this estate altogether. This order replaces the
expired 2026-09-12 Cursor routing order and overrides any document, skill, card or default that
says otherwise.

1. **Codex is the first and only adversarial / second-vendor slot.** Every cross-vendor review,
   audit or release-gate pass runs on Codex.
2. **Never invoke Cursor in any form**: no `agent`, `cursor-agent` or `cursor` CLI, no
   `CURSOR_API_KEY`, no `--lane cursor`, and no Cursor GitHub App (Bugbot, Approval Agent,
   Security Agent). Cursor is not a fallback either.
3. Any tool whose default lane chain still lists Cursor (for example
   `~/.claude/skills/pr-release-gate/scripts/independent_review.py`) must be called with
   `--lane codex` explicitly.
4. If Codex is unavailable (auth, quota or outage): wrap the call in a timeout, retry once after
   measured recovery, then file a NAMED BLOCKER on the scoreboard. Never substitute another vendor,
   and never skip the audit stage.
5. Every cross-vendor pass records that Codex ran it.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Premium Visual & Motion Standard (HARD RULE — Phill McGurk, 2 Nov 2026)

This applies to every page a customer can see.

**Current enforcement state (GP-667):** `check-visuals` runs in CI in **report-only** mode, because `visuals.config.json` sets `"mode": "report"`. It lists findings in the job summary and does not fail the PR. Switching to `"enforce"` is a separate, owner-approved change once the baseline findings are cleared. A configuration error (exit 2) fails in either mode. The scanner is a static text heuristic: a clean run, in either mode, is **not visual acceptance**. Rule 7's SDA evidence gate and the owner's review of the rendered page are still required, and manifest `credit`/`source` fields are declarations only, not verified rights. Runtime: Node 20 or later, no dependencies (`node scripts/premium-visuals/check-visuals.mjs --root .`; add `--json` for the full machine-readable report).

1. **No code-drawn graphics.** Zero TypeScript/CSS/SVG/canvas illustrations, decorative shapes, conic/radial gradient "art", clip-path shapes or placeholder images. UI icons come from a real icon set (lucide-react); logos are marked `data-pv-allow="logo"`.
2. **Real media only, in this order:** the client's own photos/video → licensed real stock (downloaded and self-hosted, never hot-linked) → Higgsfield photoreal images/video using the `cinematic-au-restoration` preset → Blender renders for products/equipment (offline turntables, never heavy runtime WebGL). Every file is listed in `media.manifest.json` with `source` (client|stock|generated|blender), `credit` and `alt`.
3. **Every marketing page uses the standard package** `@cleanexpo/premium-visuals`: `<PremiumHero>` with a muted, looping, lazy-loaded video (AV1 MP4 + WebM + H.264 MP4, poster required) or a real photo; at least one `<MotionSection>`; `<Carousel>` (Embla) for galleries, testimonials, services/courses; page transitions via `navigateWithTransition`/View Transitions; all motion honours `prefers-reduced-motion`. Start new pages from `scripts/premium-visuals/marketing-page.template.tsx.txt`. The `@cleanexpo/premium-visuals` package is **not yet installed** in CARSI, so the scaffold does not compile until it is.
4. **Premium type and layout:** Fraunces display + Manrope body + JetBrains Mono data via next/font (or the repo's approved brand system). No system/Inter/Roboto/Arial.
5. **Media budgets:** AVIF/WebP images ≤ 450 KB, videos ≤ 6 MB, no PNG/JPG > 80 KB, no .mov.
6. **Visibility pillars first:** Find → Crawl → Index → Ranking are set up before any SEO/AEO/GEO tactics.
7. **Process:** plan the page with the **SPM** skill (`.agents/skills/product/carsi-spm/SKILL.md` — spec before build, include the media plan and prompt manifest), then pass the **SDA visual and commercial evidence gate** (`.agents/skills/quality/carsi-visual-qa/SKILL.md`; `scripts/quality/sda_evidence_gate.py` or `npm run quality:sda-gate`; optional `npm run quality:sda-capture` for Playwright screenshots at 390/768/1440 with reduced-motion). Non-zero = HOLD.
8. Once the package is installed: generate media with `npx generate-media --prompts media.prompts.json` (dry run by default; `--go` uses the existing Higgsfield plan; keys from env, never printed) and render 3D with `npx blender-render model.glb --id <id>`. Neither command is available in CARSI today.
