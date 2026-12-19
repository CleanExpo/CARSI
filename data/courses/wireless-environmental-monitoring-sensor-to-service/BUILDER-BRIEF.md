# GP-809 builder brief — Wireless Environmental Monitoring: From Sensor to Service

Internal working file for the draft build (not learner-facing). Location:
`data/courses/SLUG/BUILDER-BRIEF.md` (kept outside `v1-draft/` so course-content guards do not scan it). Repo root: the worktree containing
this file. Course slug: `wireless-environmental-monitoring-sensor-to-service` (below: SLUG).

## What the course is
Self-paced CARSI course for Australian and New Zealand restoration technicians and supervisors who
install wireless environmental loggers and sell monitoring as a service. AUD 55 inc GST, 150-minute
target. 8 modules containing 23 teaching lessons, then one 24-question final assessment. Not
CEC-approved: the course names no IICRC body, no S-standard, no CEC, no certification, no
accreditation, anywhere. No designation. No manufacturer or product names in learner copy.

## Inputs you must use
- `lessons/skeleton.json`: lesson ids, titles, the diagram filename each lesson embeds, and the
  field-tool file each lesson attaches. Do not change ids or titles.
- `evidence/evidence-ledger.jsonl`: the ONLY facts you may state as fact. VERIFIED rows carry a
  source URL; JUSTIFIED rows are our own arithmetic or method; GAP rows must NOT be stated (word
  around them: "check the ATO / OAIC / ACCC / Commerce Commission / Home Affairs site for the
  current rule", no figures from those sources). Australian GST: say "GST at the current ATO rate";
  the course price "AUD 55 inc GST" is fine. Do not add any other factual claim (law, threshold,
  wavelength, product spec, statistic) that is not in the ledger. Physics definitions the ledger
  covers (RH, dew point, g/kg, differential pressure sign) are fine.
- Earlier draft manuscript and workbook (Linear documents `99ed0d75-00fd-4a5e-82fb-0ea4055720df`
  and `0cc46236-931b-4e7e-aa02-76258130ca15`, readable with the Linear `get_document` tool) are
  LEADS for structure, examples and wording. Re-check every number against the ledger formulas.
  Their Magnus constants (0.61094, 17.625, 243.04) differ from the ledger's NPL constants
  (611.2 Pa, 17.62, 243.12): use the NPL constants only.

## Lesson HTML format (write each lesson to `lessons/<key>.html`, body only, no <html>/<body>)
Seven parts, in this order, each an `<h2>` whose text starts with the part name exactly:
1. `<h2>On the job</h2>` 60–100 words: an invented AU or NZ job (place, building, people, what went
   wrong). Label invented people/places as a scenario, no real businesses.
2. `<h2>The idea</h2>` 300–600 words, one concept, plain language.
3. `<h2>See it</h2>` embed the lesson's diagram:
   `<figure><img src="/courses/SLUG/diagrams/<diagram>.svg" alt="<specific alt text>" loading="lazy" /><figcaption>...</figcaption></figure>`
   plus 2–4 sentences on what to look at.
4. `<h2>Do it in metric</h2>` one worked example with real numbers and metric units, each step
   shown. Label numbers "illustrative". The CARSI depth audit only counts a digit followed by one of:
   °C, %RH, g/kg, m, m², m³, m³/h, mm, cm, L, litres, L/s, Pa, kPa, kg, V, A, W, kW. ppm, µg/m³ and
   minutes are fine to use but do NOT count, so the example must also contain at least one of the
   counted units in real use (for example 24 °C, 65 %RH, 12.1 g/kg, 1.2 m, 10.2 m²).
5. `<h2>Field download</h2>` 2–3 sentences on the attached field tool and when to use it.
6. `<h2>Check yourself</h2>` exactly 3 questions as `<ol>`; each `<li>` has the question, then
   `<details><summary>Answer</summary><p>…answer and the practitioner reason…</p></details>`.
7. `<h2>Takeaway</h2>` two sentences plus the next step (next lesson title).
Then end with `<h3>Sources for this lesson</h3><ul>` listing `<li><a href="URL">Title</a> (accessed 4 December 2026)</li>`
for EVERY VERIFIED ledger row whose `lesson_id` is this lesson or whose `also_in` contains
`course:SLUG#<this lesson id>`, except WEM-017 (a manufacturer source: reviewer-only, never in learner
copy), and nothing else (no GAP, no JUSTIFIED, no other URL). Use the
exact `source_url` string as href. If a URL appears in two rows, list it once.

Length: each lesson 600–1,000 words total. HTML: `<p>`, `<ul>/<ol>/<li>`, `<strong>`, `<em>`,
`<table>` (with `<th>`), `<figure>`; no inline styles, no scripts, no HTML entities like `&rsquo;`
(type the character), no emoji.

## Language and rules (release blockers)
- Australian English: mould, colour, odour, metre, litre, centre, fibre, organise, analyse,
  licence (noun), practise (verb), enrol. Never color/odor/mold/meter (length)/center/fiber/analyze.
- Metric first; imperial only in brackets after the metric value. Power 230 V, 50 Hz, 10 A GPO,
  RCD; test-and-tag. Never North American mains voltages or circuits.
- Cover New Zealand alongside Australia where it differs (healthy homes, privacy principles, GST
  15%, time zones). No US framing ("not OSHA" etc.).
- Plain professional English. Banned: leverage, unleash, transformative, holistic, synergy,
  journey, "in today's fast-paced world", "not just X but Y", rhetorical questions to the reader,
  hedge stacks. Speak to "you".
- Never promise health outcomes, mould diagnosis, compliance, insurance cover or payment. A sensor
  supports investigation; it does not prove cause.
- A refused or skipped check run is a FAIL, never a pass. Report it.

## Self-check before you report
Run from the repo root and report the exit codes:
`node scripts/check-au-english.mjs` (whole repo; untracked files may be skipped, so ALSO grep your
own files for: color odor mold center fiber analyze behavior meter liter) and count words per
lesson (`python3 -c` strip tags, split).

## Method rows (rev 3)
JUSTIFIED rows WEM-020..025 and WEM-031..036 are CARSI method or arithmetic. You may teach them as
method ("check", "record", "test") without a figure. Do not cite them in the sources list (they have
no URL). Any other practical advice you want to give must fit one of these rows or be left out.
Lessons whose module already has a field tool (skeleton `fieldTool` on an earlier lesson) point the
"Field download" part at that same tool by name; do not invent a new file.

## Where internal files live (rev 3)
Only learner-facing course data goes in `v1-draft/`. The course guards (AU English, IICRC scope and
terminology, ledger checks) scan every file there, so internal tooling (this brief, `build-catalog.py`,
`images.prompts.json`, scratch notes) lives in `data/courses/SLUG/` beside `v1-draft/`, never inside it.
