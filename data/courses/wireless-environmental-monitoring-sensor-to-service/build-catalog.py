#!/usr/bin/env python3
"""Assemble v1-draft/courses-catalog.json for GP-809 from lessons/skeleton.json and lessons/<key>.html.

Run from the repo root: python3 data/courses/wireless-environmental-monitoring-sensor-to-service/build-catalog.py
Fails (exit 1) if any lesson file, diagram, field tool or the quiz file is missing. Writes nothing on failure.
"""
import json
import os
import sys

SLUG = "wireless-environmental-monitoring-sensor-to-service"
DRAFT = f"data/courses/{SLUG}/v1-draft"
PUB = f"public/courses/{SLUG}"
QUIZ = f"{DRAFT}/{SLUG}-quiz.json"
ASSESS = f"{DRAFT}/{SLUG}-assessment.json"
LEDGER = f"{DRAFT}/evidence/evidence-ledger.jsonl"

DRAFT_BANNER = (
    "<p><em>DRAFT for technical review. Scenarios, people and places are invented, and teaching "
    "numbers are illustrative. Every factual claim is recorded in the course evidence ledger.</em></p>"
)

DESCRIPTION = (
    "<p>A self-paced, Australian-produced course for restoration technicians and supervisors in Australia "
    "and New Zealand who install wireless environmental loggers and offer monitoring as a paid service.</p>"
    "<p>Eight short modules follow the chain from sensor to service: start with the question the monitoring "
    "must answer; what is inside temperature and humidity loggers, particle sensors, CO2 sensors, pressure "
    "loggers, material moisture loggers and gateways; relative humidity, dew point and grams per kilogram in "
    "metric; commissioning, side-by-side checks, clocks, time zones, data gaps, security and privacy; "
    "representative and targeted placement; reading graphs honestly and finding faults; scoping, pricing and "
    "explaining a monitoring service without overclaiming; and a practical task.</p>"
    "<p>Each lesson has a diagram, a worked example in metric units, a field download and three self-check "
    "questions. A 24-question final assessment closes the course; the pass mark is 80%, so you need 20 of 24. A sensor supports "
    "an investigation; it does not diagnose mould, prove a cause or guarantee health or compliance, and this "
    "course teaches you to say so. The completion certificate records completion of this CARSI course only.</p>"
)


def die(msg):
    print(f"build-catalog: {msg}", file=sys.stderr)
    sys.exit(1)


def main():
    sk = json.load(open(f"{DRAFT}/lessons/skeleton.json", encoding="utf-8"))
    if sk["slug"] != SLUG:
        die("skeleton slug mismatch")
    if not os.path.isfile(QUIZ):
        die(f"missing {QUIZ}")
    quiz = json.load(open(QUIZ, encoding="utf-8"))
    qz = [q for q in quiz.get("quizzes", []) if q.get("quizId") == sk["quizId"]]
    if len(qz) != 1:
        die("quiz file does not hold the skeleton quizId")
    final_title = "Final assessment"

    # Lesson images (DECISIONS #61). Inserted only when the generated file exists, so the
    # catalogue never points at a missing image.
    img = {}
    pf = f"data/courses/{SLUG}/images.prompts.json"
    if os.path.isfile(pf):
        pm = json.load(open(pf, encoding="utf-8"))
        cap = pm.get("caption", "AI illustration, not a site photo")
        for it in pm.get("items", []):
            if os.path.isfile(it["file"]):
                img[it["id"]] = ("/" + it["file"].split("public/", 1)[1], it["alt"], cap)

    modules = []
    for mi, m in enumerate(sk["modules"]):
        lessons = []
        for li, l in enumerate(m["lessons"]):
            path = f"{DRAFT}/lessons/{l['key']}.html"
            if not os.path.isfile(path):
                die(f"missing lesson file {path}")
            body = open(path, encoding="utf-8").read().strip()
            diag = f"/courses/{SLUG}/diagrams/{l['diagram']}.svg"
            if f'src="{diag}"' not in body:
                die(f"{l['key']}: lesson body does not embed {diag}")
            if not os.path.isfile(f"public{diag}"):
                die(f"{l['key']}: missing diagram file public{diag}")
            if "<h3>Sources for this lesson</h3>" not in body:
                die(f"{l['key']}: no Sources section")
            if l["key"] in img:
                src, alt, cap = img[l["key"]]
                fig = f'<figure><img src="{src}" alt="{alt}" loading="lazy" /><figcaption>{cap}</figcaption></figure>'
                if body.count("<h2>See it</h2>") != 1:
                    die(f"{l['key']}: cannot place lesson image")
                body = body.replace("<h2>See it</h2>", "<h2>See it</h2>\n" + fig, 1)
            resources = []
            tool = l.get("fieldTool")
            if tool:
                url = f"/courses/{SLUG}/field-tools/{tool}"
                if not os.path.isfile(f"public{url}"):
                    die(f"{l['key']}: missing field tool public{url}")
                resources.append({"label": l["fieldToolLabel"], "url": url, "kind": "template"})
            lessons.append({
                "id": l["id"],
                "title": l["title"],
                "contentType": "text",
                "orderIndex": li,
                "isPreview": mi == 0 and li == 0,
                "contentBody": DRAFT_BANNER + body,
                "resources": resources,
            })
        if mi == len(sk["modules"]) - 1:
            lessons.append({
                "id": sk["finalLessonId"],
                "title": final_title,
                "contentType": "quiz",
                "orderIndex": len(lessons),
                "isPreview": False,
                "contentBody": sk["quizId"],
                "resources": [{"label": final_title, "url": f"quiz:{sk['quizId']}"}],
            })
        modules.append({"id": m["id"], "title": m["title"], "orderIndex": mi, "lessons": lessons})

    course = {
        "id": sk["courseId"],
        "slug": SLUG,
        "title": "Wireless Environmental Monitoring: From Sensor to Service",
        "description": DESCRIPTION,
        "shortDescription": (
            "Install, commission and read wireless environmental loggers, and sell monitoring as an honest "
            "service: instruments and their limits, RH, dew point and g/kg in metric, placement, data gaps, "
            "time zones, security and client reporting for Australia and New Zealand."
        ),
        **({"thumbnailUrl": img["cover"][0]} if "cover" in img else {}),
        "instructorId": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
        "status": "draft",
        "priceAud": "55",
        "isFree": False,
        "durationHours": 2.5,
        "level": "Foundational",
        "category": "Indoor Air Quality",
        "tags": [
            "wireless monitoring", "environmental loggers", "psychrometry", "dew point",
            "data integrity", "client reporting", "Australia", "New Zealand",
        ],
        "iicrcDiscipline": None,
        "cecHours": 0,
        "meta": {
            "audience": "restoration technicians and supervisors who install loggers and sell monitoring",
            "buildStage": "v1-draft-pending-sme-review",
            "standard": "v1",
            "standardLevel": "L1-foundation",
            "rolePaths": ["water-and-drying", "mould-and-indoor-air", "supervisor-and-estimator"],
            "linearIssue": "GP-809",
            "githubIssue": "CleanExpo/CARSI#1395",
            "australianProduced": True,
            "newZealandCovered": True,
            "standardsReferenced": "No standard named; no standard text reproduced or paraphrased.",
            "quizFile": QUIZ,
            "practicalAssessment": ASSESS,
            "evidenceLedger": LEDGER,
            "draftNote": (
                "DRAFT v1 for SME review; must not go live. 8 modules and lesson-level inline checks are "
                "founder-directed (D-1 and D-2 decided, docs/governance/DECISIONS.md). Cover and 23 lesson "
                "images are AI illustrations (D-3) awaiting SME technical review. Open GAP ledger rows, SME review, independent review "
                "and a timed learner pilot are listed in research-pack.md."
            ),
        },
        "isPublished": False,
        "modules": modules,
    }
    out = {"version": 1, "courses": [course]}
    with open(f"{DRAFT}/courses-catalog.json", "w", encoding="utf-8") as fh:
        json.dump(out, fh, ensure_ascii=False, indent=1)
        fh.write("\n")
    n = sum(len(m["lessons"]) for m in modules)
    print(f"build-catalog: wrote {DRAFT}/courses-catalog.json ({len(modules)} modules, {n} lessons)")


if __name__ == "__main__":
    main()
