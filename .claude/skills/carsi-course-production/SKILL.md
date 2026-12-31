---
name: carsi-course-production
description: Use whenever creating, editing, refreshing, or reviewing ANY CARSI course, module, lesson, quiz, course trailer, or course marketing copy. Enforces the non-negotiable Australian-production standard (Australian English, 230V/10A power, metric units, Australian-available products, Australian standards/regulators, AUD) and the course quality bar.
---

# carsi-course-production — CARSI courses are Australian-produced (MUST-HAVE)

CARSI is an **Australian** training company (carsi.com.au), operating in the **Australian**
restoration & cleaning market. Every course, module, lesson, quiz, trailer, thumbnail and piece of
course marketing copy is **AUSTRALIAN-PRODUCED**. This is a hard requirement, not a preference —
US/UK data, spelling, power specs, or products are defects and must be corrected before publish.

## The Australian-production checklist (ALL mandatory)

You MUST create a todo for each of these and verify every one before a course is published or an
edit is saved.

### 1. Language — Australian English

- `-ise`/`-isation` (organise, specialise, minimise, optimise, standardise), `-our` (colour, odour,
  behaviour, labour, vapour), `-re` (metre, litre, centre, fibre), doubled-l (labelling, modelling,
  travelling), **mould** (not mold), **licence** (noun)/**license** (verb), **practise** (verb)/
  **practice** (noun), aluminium, tyre, sceptical, enrol/enrolment.
- BANNED US forms: color, odor, behavior, meter (as a length unit — use metre), liter, aluminum,
  mold, fiber, center, defense, "license" as a noun.

### 2. Electrical & power — Australian

- Mains = **230 V nominal, 50 Hz** single-phase (**400 V** three-phase). Standard outlet = **10 A
  GPO** (general power outlet), AS/NZS 3112 plug. Common circuits **10 A / 16 A / 20 A**.
- **Safety switch / RCD**; portable electrical gear is **test-and-tagged** (AS/NZS 3760).
- Redo ALL amp/circuit/power maths at **230 V** (a device is far fewer amps at 230 V than at 115 V).
- BANNED: 110/115/120 V, US "15 A / 20 A circuit" framing, NEMA plugs, "amps @115V".

### 3. Units — metric first

- Metres, millimetres, m², litres, kilograms, °C, kPa/Pa; airflow in **m³/h or L/s** (CFM only as an
  imported spec, with the metric equivalent). Convert imperial source data (e.g. IICRC S500 spacing
  in feet) to **metric primary**, imperial in parentheses.

### 4. Products & equipment — available in Australia, current

- Reference brands/models **actually sold in Australia** through Australian distributors, in
  **240 V/50 Hz** configuration. **State the date** of the availability check (products change).
  An Australian distributor's or stockist's own product page is enough evidence for
  **availability only** (VERIFIED at grade C1 with `claim_type: "availability"`, DECISIONS #54),
  never for a performance or specification claim.
- Do NOT cite US-only products, US voltages, or US spec sheets as if locally available. Where a US
  brand sells in Australia, use its **Australian distributor + 240 V model + AU pricing**.

### 5. Standards & regulation — Australian

- **AS/NZS** standards; **Safe Work Australia** + state WHS regulators; state **EPA**; **GHS/Safe
  Work Australia** SDS; Poisons Information **13 11 26**; Australian Consumer Law; TGA for any
  therapeutic/disinfection claims. IICRC standards (S500 etc.) ARE used in Australia — cite them, but
  frame within the **Australian regulatory context**, never as US-only.
- AU terminology: GPO, RCD/safety switch, tag-and-test, SWMS, JSEA, site induction, White Card.

### 5a. New Zealand — every course covers AU + NZ (MUST, founder 2026-11-02, DECISIONS #35)

- CARSI courses serve **Australia and New Zealand**. Wherever NZ law, regulators or thresholds
  differ, state the NZ position alongside the Australian one: the **Health and Safety at Work Act
  2015 (HSWA)** and its regulations, **WorkSafe New Zealand**, NZ Workplace Exposure Standards,
  **EPA NZ** (hazardous substances), and NZ notifiable-event duties. Where nothing differs (AS/NZS
  standards, 230 V/50 Hz, metric), one statement covers both.
- Verify each NZ fact against a primary NZ source (worksafe.govt.nz, legislation.govt.nz,
  epa.govt.nz) and log it in the evidence ledger. An unverified NZ claim is cut or worded as
  "check WorkSafe NZ", never guessed from the Australian position.
- New builds include NZ from the start. Existing courses gain NZ coverage when they are rebuilt or
  currency-reviewed. Pricing stays AUD.
- Do not frame content around the US ("not OSHA", "US→AU translation"). State the AU/NZ position
  directly.

### 6. Market context — Australian

- **AUD** pricing (note "inc GST" where relevant), Australian climate/seasons, Australian job types,
  Australian facilities (schools, childcare, aged care, strata), Australian examples and place names.

### 7. E-E-A-T — Australian authority

- Cite Australian bodies and sources; anchor authority to the Australian industry and the founder
  (Phill McGurk). Honour the SEO/GEO/AEO initiative (see memory `carsi-seo-geo-aeo-initiative`).

### 8. IICRC CEC terminology — licence-critical (MUST)

- CARSI is an **IICRC Approved CEC Provider** (the IICRC's own term, GP-704). It does NOT deliver
  IICRC courses or certification. Take the wording from `src/lib/iicrc/approved-wording.ts`;
  never retype it.
- A single class is "approved for IICRC CECs" ONLY when it is listed in
  `data/seed/cec-approvals.json`. A course not in that register names no IICRC at all (GP-748).
- Never call CARSI or any course "accredited" in connection with the IICRC or CECs, in any form.
  The guard `src/lib/iicrc/approved-provider-wording.test.tsx` fails the build on the retired
  wording.
- BANNED in any selling/descriptive context: "IICRC courses", "IICRC certification course(s)",
  "IICRC-certified course(s)", "get IICRC certified with CARSI", or any copy implying CARSI
  delivers IICRC certification, examinations, or credentials. IICRC certification is obtained only
  through **IICRC-approved schools and examinations**; CARSI courses earn **CECs** toward
  maintaining an existing IICRC certification.
- **CARSI DESIGNATION RULE (founder 2026-07-10 — MUST).** CARSI issues its OWN credentials, the
  **CARSI Southern Hemisphere Restoration Designations** (e.g. "CARSI Water Restoration Practitioner",
  "CARSI Mould Remediation Practitioner") — like the RIA issuing its own designations, not teaching
  IICRC's. So a CARSI course is **never** branded with an IICRC discipline **acronym**
  (WRT/ASD/AMRT/FSRT/CCT/TCST) and **never** "[discipline]-aligned". Set `iicrcDiscipline: null`;
  put the credential in `meta.designation` + `meta.designationProgram`. Dual value: a CARSI
  designation that **also earns IICRC CECs**.
- FINE: _referencing_ a student's own existing IICRC certification (recert reminders, member number,
  CEC tracking), a third-person fact ("FSRT is an IICRC certification covering…"), and citing an
  IICRC S-standard **nominatively** ("ANSI/IICRC S500"). BANNED: using an IICRC discipline acronym or
  "[discipline]-aligned" to name/brand a CARSI course or its trainees.
- Getting this wrong can cost the licence to sell courses — treat as a release blocker. Enforced by
  `npm run check:iicrc-terminology`.

### 9. Other trades: suggest, never perform (MUST, founder 12/2026)

Phill: "We can suggest these Professional Trades, we dont perform them." It covers every course, old
and new. The lesson says what the technician sees, records and stops, and which trade to call.

- **Electrical:** a licensed electrician isolates and confirms. Nobody steps onto a wet floor near
  power until that is done. Solar panels and batteries can stay live with the mains off, so the
  electrician's check covers them.
- **Leaks:** technicians narrow down where water comes from with a thermal camera and moisture
  meter. A plumber or leak detection company finds the leak. No dye testing by technicians.
- **Air conditioning:** technicians look, switch it off at the controller, seal the vents and record.
  A qualified technician opens, cleans and repairs it.
- **Structure, pests, gas, asbestos removal:** recommend the licensed trade in writing.

### 10. Entry and disturbance safety (MUST)

Every fault below was found in a real CARSI lesson in December 2026. Look for all of them.

- **Flooded basements and underfloor areas:** never one person alone. Power confirmed off, a competent
  person checks the structure and decides whether it is a confined space, and a trained standby
  person stays outside. Use the approved sentence word for word: "The standby person does not go in
  to attempt a rescue." If it is not a confined space, the competent person still decides what must
  be in place before anyone enters.
- **Damaged chemical containers:** keep everyone out until a competent person has assessed the area.
  Never send a technician to put up barriers first.
- **Cutting, drilling, sanding or lifting old materials:** asbestos check first, samples included.
- **Protective gear** comes off in a separate dirty area, never in the clean zone.
- **Isolate and unplug** a machine before opening it or pulling a filter.

### 10a. Safety rules, written once (MUST, 30/12/2026)

These repeat across courses, and copies drifted apart. Use this wording in every lesson, card, diagram, quiz, script
and staged draft. After changing one copy, search for the others. `src/lib/courses/course-safety-rules.test.ts` fails on
wordings that were wrong before; add to it when a new one is found.

- **Air conditioning:** if the unit, its controller or any switch, wiring or floor near them is wet, or you are not
  sure, do not touch it. Keep clear and call a licensed electrician. Only if all are dry, switch it off at the
  controller. That is not electrical isolation.
- **A trip:** if an RCD, breaker or board trips, even once, leave it off and do not reset it. Keep clear of anything
  wet. A licensed electrician finds the cause before the power goes back on.
- **Load:** budget in rating plate amps. Volts times amps is VA (divide by 1,000 for kVA), never watts, unless the
  plate gives watts or a power factor.
- **Outlet and circuit are separate limits:** never more than 10 A through any 10 A outlet, plug, lead or power board,
  whatever the circuit is rated. No more than 10 A on a circuit unless an electrician confirms a higher rating.
- **Needles and syringes:** stop, do not touch, with or without gloves. Keep people away. A trained person uses tongs
  and a sharps container. Pins and staples in furniture are a separate line.
- **Before anything is cut, drilled, lifted, moved or removed:** asbestos assessed. Before high risk construction work
  starts: its method statement ready.
- **Stops come before the step, in this order:** (1) stay out, and keep others out, until an electrician confirms the
  power is off and it is safe to enter; (2) ceiling, floor and structure checked; (3) the material cleared of asbestos
  and, where it matters, lead, not just "results back"; (4) hidden cables and pipes found and isolated by the right
  trade; (5) dirty water and mould contained, protection on; (6) only then use meter pins, lift, cut, drill or remove.
  Use the parts a passage needs. Judge every lesson, question, card and diagram alone, because a learner may see only
  that one.
- **Switchboard:** use the founder's approved wording, stops first (storm, then a board that water has ever reached, then
  "Go to the switchboard only if..."). Copy it from the Category 3 lesson. Don't write a new version.
- **Gear comes off last:** clean tools and seal bags with protection on, then take the gear off.
- **New Zealand, possible fall of 5 m or more:** WorkSafe told at least 24 hours before the work starts. Record the
  kind of work, the time notified, the earliest start and any exclusion relied on.
- **Mould and time:** 48 hours or more, or any growth, stops the job. Tell the household only what was seen.

### 11. Quiz rules (MUST)

- Ask only what the lesson teaches. If the lesson does not settle it, replace the question.
- One clearly right answer. Wrong options are mistakes a real technician could make, never silly.
- The right answer is not usually the longest, and its position varies
  (`npm run check:quiz-balance -- --enforce=<slug>`).
- Test it: a fresh AI sits the quiz from the lesson text without the answer key, and another tries it
  without the lesson. A quiz that can be passed without the lesson is too easy.
- When a lesson changes, check its quiz, field tool, diagram, course page, objectives, learning time
  and application papers too. Load a lesson and its quiz together, so no learner is marked wrong for
  answering what the lesson says.
- Never put quiz answers for a live course in a pull request description or a ticket that copies to
  GitHub.

### 12. Hours

- Work out learning time from a word count (founder's rate: 6,000 to 7,000 words an hour) and say it is
  an estimate. Record it in `meta.measuredLength` and update it when the text changes. The founder
  sets the hours; never stretch or trim a displayed number to fit a credit.

## Course quality bar (applies with the AU standard)

- Real, substantive modules (not stubs); consistent structure; correct `iicrcDiscipline` (or neutral
  for general/knowledge courses); CEC hours only when the IICRC has approved the course in `data/seed/cec-approvals.json`
  (founder decides value).
- Every course has a generated cover image (see the minimum deliverable below). The data-driven
  `CourseTextThumbnail` placeholder is only a fallback while the cover is being made. Never use
  ad-hoc stock cover images.
- Trailers are branded Remotion renders **with audio** (voiced via the sanctioned Synthex ElevenLabs
  config, single voice) — a silent trailer is a defect.

## Minimum deliverable for every course (MUST, founder 19/11/2026)

Phill: "This is the absolute minimum I am expecting for the CARSI Course Development system."
A course that misses any item below is not ready to launch or to sell. Make a todo for each item
on every course build or upgrade. The same list is in `docs/content/COURSE_STANDARD.md` §4.1.

1. **Cover image.** Generate it for the course with the OpenAI image model (`gpt_image_2_6` on the
   Higgsfield plan, or `npm run db:thumbnails:generate -- --slug=<slug>`, which runs the official
   Codex CLI signed in with ChatGPT on DR4 or the Mini; there are no API credits and it cannot
   run in GitHub Actions), and set it as `thumbnailUrl`. No stock images. Never let the model draw words or logos.
2. **A lesson-specific OpenAI image in every teaching lesson.** Write each prompt from that
   lesson's own job, material or technique, set on an Australian or New Zealand site, so no two
   lessons share a generic scene. Store the image as webp in `public/courses/<slug>/images/`, and
   give it alt text and the caption "AI illustration, not a site photo".
3. **A diagram in every teaching lesson**, built to the diagram rules below and passing
   `npm run check:course-diagrams`.
4. **The seven-part layout** (`COURSE_STANDARD.md` §4) in every teaching lesson: On the job, The
   idea, See it, Do it in metric, Field download, Check yourself, Takeaway.
5. **Four learning styles in every teaching lesson:**
   - **See it:** the image and the diagram.
   - **Read it:** The idea and the Takeaway.
   - **Do it:** the metric worked example and the field download.
   - **Recall it:** the Check yourself questions and the module check.
     Listening (ElevenLabs narration) is optional. It costs money per character, so it needs the
     founder's approval of a quoted cost first.
6. **Guardrails.**
   - Never put IICRC standard text in an image prompt or any other AI prompt.
   - Use only images made on plans CARSI already pays for, with no new spend.
   - Look at every image and diagram in a real browser, on a desktop and on a phone, before review.
   - A wrong, generic or garbled image is a defect: remake it.

## Course diagrams — fit, clear, branded (MUST)

Founder-approved 20/10/2026 on the Level 2 Mould Remediation diagrams; every course from now on.
Diagrams are hand-written SVG in `public/courses/<slug>/diagrams/`, embedded in lessons as `<img>`.

- **Nothing cut off.** Every element sits inside the viewBox (`0 0 800 H`, width 800). Grow `H`
  rather than crowd; never let a card, label or footer run past an edge.
- **Nothing collides.** No text over other text, no line or arrow through a label, no label
  straddling or touching a shape (keep 4px clear; 3px inside a box). Card rows use the course card
  grid (4 per row, or 3 for longer text) instead of one row that overflows.
- **Arrows connect.** Every arrowhead lands on, or passes through, the shape it points at. Arrow
  direction and its label agree.
- **CARSI logo on every diagram.** The header wordmark `public/logo/logo1.png` (dark lettering; never
  `dark-logo.png`, which vanishes on white) — trimmed, 240×62, flattened on white, 256 colours —
  embedded as a base64 `<image x="656" y="14" width="120" height="31">` top-right, level with the
  title. Embedded because an SVG loaded through `<img>` cannot fetch external files. Copy the
  exact tag from any Level 2 mould diagram. It must stay 4px clear of everything.
- Footer stays `CARSI · <course> · schematic, not to scale`. Teaching content does not change
  when fixing layout.
- **Check:** `npm run check:course-diagrams` (headless Chromium measures every element; exit 1
  on any finding, including a missing logo). Pass `--chromium <path>` if Playwright's browser is
  not installed. Then look at each diagram rendered — the check measures, the eye confirms.
- Known limit: on a phone a diagram scales to about 43%, so 11px labels read small.

## Research pipeline — models find, sources prove (MUST, founder 20/11/2026)

Course facts never come from an agent's training knowledge. Phill, 20/11/2026: use the models'
strengths to discover and research, and stop defaulting to what the LLM remembers. Every
substantive point (law, duty, number, limit, date, product, standard edition) runs this route
**before** it is written into a lesson:

1. **Write the claims down first**, one per line, in `claims.jsonl`
   (`{"id","claim","jurisdiction":"AU|NZ|AU+NZ"}`), in plain ASCII text (the runner refuses
   curly quotes, long dashes and other special characters). Write legal sections as
   "section 274", not "s 274": a lone "s" before a number reads as an S-standard and is
   refused. Training knowledge may suggest a
   claim; it never settles one.
2. **Cross-check with two independent models**. Install its one package first
   (`python3 -m pip install -r scripts/research/requirements.txt`, pypdf for PDF sources); a
   model run and `--recheck` refuse to start if pypdf cannot be imported (`--summary` does not need it). Then:
   `python3 scripts/research/crosscheck.py --claims claims.jsonl --out results.jsonl --max-usd <n>`.
   It sends each claim to Kimi (`moonshotai/kimi-k3.1-pro`) and DeepSeek
   (`deepseek/deepseek-v4.1-flash-1017`) through OpenRouter with web search, asks for primary
   sources only, then fetches each cited page and checks the quoted words are on it
   (`QUOTE_FOUND`). Cap: USD 20/day, checked against OpenRouter's live figure and a shared
   daily record on this Mac (`~/.local/state/carsi-research/`, booked before every call), plus
   `--max-usd` per run; the key is read from
   Keychain item `openrouter-api-key`. Authority: Phill, 20/11/2026, CARSI course research only.
3. **Read the result, do not trust it.** A model answer is a lead (grade L). A claim enters the
   ledger as `VERIFIED` only after the primary source is opened and the quote confirmed there
   (`QUOTE_FOUND`, or opened by hand for a PDF). The two models disagree, or either says
   `CONTRADICTED`/`PARTLY`: open the source and correct the claim, or cut it. Nothing found:
   `GAP`.
4. **Never send IICRC standard text or IICRC standard claims to the runner.** It refuses any claim
   naming IICRC or an S-standard, however it is spaced or punctuated; those stay
   `GAP`/`substantiate` against the licensed index. The guard catches what a person types, not a
   deliberate disguise ("S five hundred"): never try to word a standard past it.
5. **Keep `results.jsonl` beside the ledger** as the research record for the course.

## Evidence layer — cite-or-cut (MUST for Course Standard v1 and designation courses)

BACKLOG #21 / the Evidence Engine TEACH stage. **No graded source, no claim.** Full template:
`references/evidence-layer-template.md`; validator-passing examples:
`references/evidence-layer-template.example.jsonl`.

- **Four parts per substantive point** (any number, threshold, safety step, duty, standard, product,
  price or outcome): the governing requirement (standard or law, nominative, **with edition**) ·
  why it works (mechanism, CARSI's own words) · what the evidence shows (graded) · a public
  source list.
- **Grades are the 2nd Brain's Admiralty A1–C3.** A = regulator, legislation, standards body,
  university, peer-reviewed (a vendor is never A); B = practitioner or partial read; C = individual
  or commercial. Below C3 or ungraded is unusable.
- **One ledger per course** in the existing `course-truth` schema —
  `data/courses/<slug>/evidence/evidence-ledger.jsonl`, pointed to by `meta.evidenceLedger` — plus
  `lesson_id`, `part`, `evidence_grade`, `check_by`. Statuses: `VERIFIED` (source opened, quote ≤ 25
  words) · `JUSTIFIED` (our arithmetic or a labelled illustrative number, with reasoning) · `GAP`
  (not yet verifiable). **An open `GAP` on a substantive point blocks go-live.**
- **Standards wording is always `GAP` / `substantiate` for an agent**: the licensed index is not in
  this repo and IICRC text may not enter any AI tool. Record the nominative citation and edition
  (estate ruling S500:2025). Cite a `§` only if it exists in the licensed index.
  Make positive claims only: an absence claim about any standard is banned.
- **Each teaching lesson ends with `<h3>Sources for this lesson</h3>`**, listing only what that
  lesson's ledger holds. Never list a `GAP`.
- **Validate, and prove the validator can fail:** `node scripts/audit/validate-ledger.mjs <ledger>`
  must exit 0, a planted bad entry must exit 1, and `node scripts/audit/check-mutants.mjs` must pass.
  Not CI-enforced yet — BACKLOG row 28 wires it.

## Verification (before publish / before saving an edit)

Scan the content and reject on any hit:

- US spellings (color/odor/meter/mold/fiber/center/license-noun).
- `115V` / `15A circuit` / feet / sq ft / inches without a metric primary.
- US-only products or US voltages presented as locally available.
- IICRC terminology: "IICRC course(s)" / "IICRC certification course" / "IICRC-certified course" /
  "get IICRC certified with CARSI" in selling copy — must be "IICRC CEC course(s)".
- Silent trailer (no audio stream).
- Any course diagram finding from `npm run check:course-diagrams` (cut off, collision, dangling
  arrow, missing CARSI logo).
- For a v1 or designation course: an evidence ledger that fails `validate-ledger.mjs`, an open
  `GAP` on a substantive point, an unversioned standards citation, or a lesson source list that
  does not match its ledger.
  Fix all before the course goes live. Prod publish/unpublish remains founder-gated.

## Course build loop

One course, one writer, one observable state. Every command takes the course slug (`<slug>`).

1. Claim the lock before the first edit: `npm run course:lock -- claim <slug> --holder <name>`. The holder token is saved at `<git-dir>/course-lock-tokens/<slug>` (`<git-dir>` is the output of `git rev-parse --git-dir` in your worktree); never print it, paste it or commit it.
2. On the Mac Mini, run `npm run course:preflight` before a long run. It names the first failing condition and what it did not check. A pass covers only its moment.
3. Edit. Iterate with a partial doctor (`npm run course:doctor -- <slug> --only <check>`); a partial run writes no receipt.
4. Commit the course files.
5. See where the course is at any time: `npm run course:status -- <slug>`. States are PASS, FAIL, STALE, NOT RUN and UNKNOWN; only PASS counts.

## Release path

Run these in order, one at a time, from the course worktree.

1. Commit. Run one full doctor on the committed HEAD: `npm run course:doctor -- <slug>`.
2. `npm run course:status -- <slug> --gate` must exit 0 (lock, doctor receipt and committed course inputs all PASS).
3. `pr_release_gate.py issue`, with no other node job running.
4. `git push -u origin <branch>`. The pre-push hook verifies; never run `pr_release_gate.py verify` on its own (it re-runs the whole suite, about 21 minutes, on a head that has not changed).
5. `pr_release_gate.py pr-create`: the only step that dispatches ci.yml and waits.
6. `npm run course:status -- <slug> --released` must exit 0 (pushed, CI on HEAD, draft PR on HEAD, all PASS). Release the lock only after that: `npm run course:lock -- release <slug> --holder <name>`.

A GitHub run counts only when its `headSha` equals HEAD and the branch tip on origin. Locks held on another machine's clone are not visible here.

Resume commands, by what `course:status` shows:

- `--gate` shows doctor STALE `head_sha`: run a full doctor on HEAD, then `--gate` again.
- The gate refused, or CI is red: fix, commit, restart at step 1.
- Pushed without a PR: run `pr-create` again.
- Status shows `no CI run <N> min after PR`: `gh workflow run ci.yml --ref <branch>` once, then watch with `course:status`.

## Governance

Prod DB is unreachable locally; course data changes go via the founder's authed admin session (guarded
full-echo PATCH — preserve modules/price/publish/introVideoUrl). `main = prod` (DO deploy_on_push).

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
  Courses may reference a standard nominatively ("aligned to AS-IICRC S500:2025") — never paste
  its sections, tables or procedures. The course-kit excerpt heuristic
  (`src/lib/course-kit/standards-excerpt.ts`, `scanCourseForStandardExcerpts`) flags suspected
  pasted standard text at scaffold time — treat a hit as a release blocker until cleared.
- **Never use IICRC logos or marks without written permission.** The "IICRC" wordmark is
  nominative-use only; logo rights attach to Certified Firms/Registrants under signed agreements,
  and the IICRC publicly enforces violations (its "Invalid Firms" list). CARSI currently uses no
  IICRC mark — keep it that way unless the founder holds written permission.
