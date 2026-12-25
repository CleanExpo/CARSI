#!/usr/bin/env python3
"""Speak a course's lesson scripts with Kokoro, an open voice model that runs on this machine.

Free to run: no key, no credits, nothing is sent anywhere.
Reads  data/courses/<slug>/watch-listen/script.json and say-as.json
Writes <work>/a/v<lesson>_<scene>.wav, l<lesson>.wav and l<lesson>.json (paragraph times).

Usage: python3 scripts/watch-listen/narrate.py --slug <slug> --work <dir> [--lessons 1 2]
Needs: kokoro-onnx, soundfile, and the model as <work>/kokoro.onnx and <work>/voices.bin
"""
import argparse
import json
import re
from pathlib import Path

import numpy as np
import onnxruntime as rt
import soundfile as sf
from kokoro_onnx import Kokoro

VOICE, SPEED = "bf_emma", 0.82
SENTENCE_GAP, PARAGRAPH_GAP = 0.15, 0.7
ROOT = Path(__file__).resolve().parents[2]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--slug", required=True)
    ap.add_argument("--work", type=Path, required=True)
    ap.add_argument("--lessons", nargs="*")
    ap.add_argument("--threads", type=int, default=2)
    a = ap.parse_args()
    source = ROOT / f"data/courses/{a.slug}/watch-listen"
    script = json.loads((source / "script.json").read_text())
    # How to speak phone numbers and standards that are written as figures on screen.
    say_as = json.loads((source / "say-as.json").read_text())
    out = a.work / "a"
    out.mkdir(parents=True, exist_ok=True)

    options = rt.SessionOptions()
    options.intra_op_num_threads = a.threads
    session = rt.InferenceSession(str(a.work / "kokoro.onnx"), options, providers=["CPUExecutionProvider"])
    voice = Kokoro.from_session(session, str(a.work / "voices.bin"))

    def say(text):
        for written, spoken in say_as.items():
            text = text.replace(written, spoken)
        parts, rate = [], 24000
        for sentence in re.split(r"(?<=[.?!])\s+", text):
            audio, rate = voice.create(sentence, voice=VOICE, speed=SPEED, lang="en-gb")
            parts += [audio, np.zeros(int(rate * SENTENCE_GAP), dtype=audio.dtype)]
        return np.concatenate(parts), rate

    for m in a.lessons or script:
        for i, scene in enumerate(script[m]["scenes"]):
            sf.write(out / f"v{m}_{i}.wav", *say(scene["say"]))
        parts, cues, t = [], [], 0.0
        for paragraph in script[m]["listen"]:
            audio, rate = say(paragraph)
            cues.append([round(t, 2), round(t + len(audio) / rate, 2)])
            parts += [audio, np.zeros(int(rate * PARAGRAPH_GAP), dtype=audio.dtype)]
            t += len(audio) / rate + PARAGRAPH_GAP
        sf.write(out / f"l{m}.wav", np.concatenate(parts), rate)
        (out / f"l{m}.json").write_text(json.dumps(cues))
        print(m, "done", round(t), flush=True)


if __name__ == "__main__":
    main()
