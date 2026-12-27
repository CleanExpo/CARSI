#!/usr/bin/env python3
"""Speak a course's lesson scripts with the ElevenLabs voice used across the products.

Reads  data/courses/<slug>/watch-listen/script.json and say-as.json
Writes <work>/a/v<lesson>_<scene>.wav, l<lesson>.wav and l<lesson>.json (paragraph times).

Every character uses plan credits, about one credit each with this model. Run --dry-run first to see the estimate; --max-credits stops the run.
Finished clips are kept in <work>/clips and reused while their words are unchanged.

Usage: python3 scripts/watch-listen/narrate.py --slug <slug> --work <dir> [--lessons 1 2]
           [--dry-run] [--max-credits 50000]
Needs: ffmpeg, and ELEVENLABS_API_KEY in the environment for clips not made yet.
"""
import argparse
import hashlib
import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.request
import wave
from pathlib import Path

# "Emily - Australian Female", the voice Margot speaks with in every product.
VOICE = "p43fx6U8afP2xoq1Ai9f"
# eleven_multilingual_v2 let her accent drift to American r sounds in many passages.
MODEL, LANGUAGE = "eleven_turbo_v2_5", "en"
SETTINGS = {"stability": 0.5, "similarity_boost": 0.75, "style": 0.0, "use_speaker_boost": True}
CREDITS_PER_CHARACTER = 1.1
RATE, PARAGRAPH_GAP = 44100, 0.7
LOUDNESS = -18.0  # LUFS. Clips arrive up to 9 dB apart, so each is brought to one level.
ROOT = Path(__file__).resolve().parents[2]


class Narrator:
    def __init__(self, clips, say_as, max_credits, dry_run):
        self.clips, self.say_as, self.dry_run = clips, say_as, dry_run
        self.max_credits, self.spent = max_credits, 0
        self.key = os.environ.get("ELEVENLABS_API_KEY", "")

    def pcm(self, text, before="", after=""):
        """Mono 16-bit samples for one passage. Neighbouring text keeps the tone even."""
        for written, spoken in self.say_as.items():
            text = text.replace(written, spoken)
        name = hashlib.sha256(json.dumps([VOICE, MODEL, SETTINGS, text]).encode()).hexdigest()[:20]
        clip = self.clips / f"{name}.mp3"
        if not clip.exists():
            estimate = round(len(text) * CREDITS_PER_CHARACTER)
            if self.spent + estimate > self.max_credits:
                sys.exit(f"Stopped before passing --max-credits: {self.spent} used")
            if self.dry_run:
                self.spent += estimate
                return b""
            audio, cost = self.request(text, before, after)
            self.spent += cost if cost is not None else estimate
            clip.write_bytes(audio)
        if self.dry_run:
            return b""
        report = subprocess.run(
            ["ffmpeg", "-hide_banner", "-nostats", "-i", str(clip), "-af", "ebur128", "-f", "null", "-"],
            check=True,
            capture_output=True,
            text=True,
        ).stderr
        gain = LOUDNESS - float(re.findall(r"I:\s+(-?[\d.]+) LUFS", report)[-1])
        level = f"volume={gain:.2f}dB,alimiter=limit=0.79:level=false"
        return subprocess.run(
            ["ffmpeg", "-v", "error", "-i", str(clip), "-af", level, "-ac", "1", "-ar", str(RATE), "-f", "s16le", "-"],
            check=True,
            capture_output=True,
        ).stdout

    def request(self, text, before, after):
        if not self.key:
            sys.exit("ELEVENLABS_API_KEY is not set")
        body = {"text": text, "model_id": MODEL, "language_code": LANGUAGE, "voice_settings": SETTINGS}
        if before:
            body["previous_text"] = before
        if after:
            body["next_text"] = after
        request = urllib.request.Request(
            f"https://api.elevenlabs.io/v1/text-to-speech/{VOICE}?output_format=mp3_44100_128",
            data=json.dumps(body).encode(),
            headers={"xi-api-key": self.key, "Content-Type": "application/json"},
        )
        try:
            with urllib.request.urlopen(request, timeout=180) as response:
                cost = response.headers.get("character-cost")
                return response.read(), int(cost) if cost else None
        except urllib.error.HTTPError as error:
            sys.exit(f"ElevenLabs refused ({error.code}): {error.read().decode()[:300]}")


def write_wav(path, samples):
    with wave.open(str(path), "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(RATE)
        out.writeframes(samples)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--slug", required=True)
    ap.add_argument("--work", type=Path, required=True)
    ap.add_argument("--lessons", nargs="*")
    ap.add_argument("--max-credits", type=int, default=50000)
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    source = ROOT / f"data/courses/{a.slug}/watch-listen"
    script = json.loads((source / "script.json").read_text())
    # How to speak phone numbers and standards that are written as figures on screen.
    say_as = json.loads((source / "say-as.json").read_text())
    out, clips = a.work / "a", a.work / "clips"
    out.mkdir(parents=True, exist_ok=True)
    clips.mkdir(parents=True, exist_ok=True)
    narrator = Narrator(clips, say_as, a.max_credits, a.dry_run)

    def speak(passages):
        for i, text in enumerate(passages):
            before = passages[i - 1] if i else ""
            after = passages[i + 1] if i + 1 < len(passages) else ""
            yield narrator.pcm(text, before, after)

    for m in a.lessons or script:
        for i, samples in enumerate(speak([s["say"] for s in script[m]["scenes"]])):
            if not a.dry_run:
                write_wav(out / f"v{m}_{i}.wav", samples)
        parts, cues, t = [], [], 0.0
        for samples in speak(script[m]["listen"]):
            length = len(samples) / 2 / RATE
            cues.append([round(t, 2), round(t + length, 2)])
            parts += [samples, bytes(2 * int(RATE * PARAGRAPH_GAP))]
            t += length + PARAGRAPH_GAP
        if not a.dry_run:
            write_wav(out / f"l{m}.wav", b"".join(parts))
            (out / f"l{m}.json").write_text(json.dumps(cues))
        print(m, "done", f"{t:.0f}s,", narrator.spent, "credits so far", flush=True)


if __name__ == "__main__":
    main()
