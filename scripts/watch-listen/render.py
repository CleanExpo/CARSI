#!/usr/bin/env python3
"""Render a course's short lesson videos, spoken lessons, captions and posters.

Inputs:  data/courses/<slug>/watch-listen/script.json   scenes, spoken text
         <work>/a/v<lesson>_<scene>.wav, l<lesson>.wav, l<lesson>.json   from narrate.py
         <work>/img/<img>.png                            16:9 pictures
         <work>/img/<clip>.mp4                           for a scene with "clip": waits on its
                                                         first frame for "clipStart" seconds,
                                                         plays once, then holds its last frame.
                                                         "lead" names a picture to show while it
                                                         waits. Without "clip", the scene shows
                                                         "lead" for "leadSeconds", then <img>
Outputs: public/courses/<slug>/media/m<lesson>.{mp4,mp3,vtt}, m<lesson>-poster.webp
         <out-json>  timings used by src/lib/lms/watch-listen/

Usage: python3 scripts/watch-listen/render.py --slug <slug> --work <dir> --out-json <file>
Needs: ffmpeg, Pillow, numpy, soundfile, and Manrope as <work>/manrope-800.ttf
"""
import argparse
import json
import re
import subprocess
from pathlib import Path

import numpy as np
import soundfile as sf
from PIL import Image, ImageDraw, ImageFont, ImageOps

W, H, STRIP, FPS, GAP = 1280, 720, 112, 25, 0.5
NAVY = (4, 20, 38)
ROOT = Path(__file__).resolve().parents[2]


def seconds(path):
    info = sf.info(str(path))
    return info.frames / info.samplerate


def run(*args):
    subprocess.run(["ffmpeg", "-v", "error", "-y", *map(str, args)], check=True)


def stamp(t):
    return f"{int(t // 3600):02d}:{int(t % 3600 // 60):02d}:{t % 60:06.3f}"


def pauses(wav, shortest=0.2):
    """Where speech stops for a moment: (start, end) of each quiet stretch between words."""
    audio, rate = sf.read(wav, dtype="float32")
    step = rate // 100
    level = np.sqrt((audio[: len(audio) // step * step].reshape(-1, step) ** 2).mean(1))
    quiet = np.concatenate([[False], level < 0.01, [False]])
    edges = np.flatnonzero(quiet[1:] != quiet[:-1]).reshape(-1, 2) / 100
    return [(a, b) for a, b in edges if b - a >= shortest and a > 0 and b < len(level) / 100]


def said(text):
    """Rough speaking length. Digits are spoken as words, so they count for more."""
    return len(text) + 4 * sum(c.isdigit() for c in text)


def sentence_ends(sentences, duration, gaps):
    """Match each sentence end but the last to a pause, in order, nearest to where it should fall."""
    total, guess, run = sum(map(said, sentences)), [], 0
    for s in sentences[:-1]:
        run += said(s)
        guess.append(duration * run / total)
    if len(gaps) < len(guess):
        return guess
    # best[k] = (cost, chosen pauses) for the sentences so far, the last one ending at pause k
    # Longer pauses are likelier to end a sentence, so they cost less.
    cost = lambda g, k: abs(gaps[k][1] - g) - 4 * min(gaps[k][1] - gaps[k][0], 1)
    best = {k: (cost(guess[0], k), [k]) for k in range(len(gaps))} if guess else {}
    for g in guess[1:]:
        step = {}
        for k in range(len(gaps)):
            before = [best[n] for n in best if n < k]
            if before:
                c, chosen = min(before)
                step[k] = (c + cost(g, k), chosen + [k])
        best = step
    return [gaps[k][1] for k in min(best.values())[1]] if best else []


def caption_lines(text, start, duration, wav):
    """Split a scene into short captions. Sentences change on the pauses in the recording."""
    sentences = re.split(r"(?<=[.?!])\s+", text)
    marks = [0, *sentence_ends(sentences, duration, pauses(wav)), duration]
    for sentence, begin, end in zip(sentences, marks, marks[1:]):
        words = sentence.split()
        parts = max(1, -(-len(words) // 13))
        size = -(-len(words) // parts)
        chunks = [" ".join(words[i : i + size]) for i in range(0, len(words), size)]
        t, total = start + begin, sum(map(said, chunks))
        for c in chunks:
            length = (end - begin) * said(c) / total
            yield t, t + length, c
            t += length


def strip(text, font_path):
    im = Image.new("RGB", (W, STRIP), NAVY)
    d = ImageDraw.Draw(im)
    size = 46
    while d.textlength(text, font=ImageFont.truetype(font_path, size)) > W - 96:
        size -= 2
    d.text((48, STRIP / 2), text, font=ImageFont.truetype(font_path, size), fill="white", anchor="lm")
    return im


def fitted(path, scene):
    """The picture cropped to the frame, at twice the size so the slow move does not shimmer."""
    size = (W * 2, (H - STRIP) * 2)
    return ImageOps.fit(Image.open(path).convert("RGB"), size, centering=scene.get("centre", (0.5, 0.5)))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--slug", required=True)
    ap.add_argument("--work", type=Path, required=True)
    ap.add_argument("--out-json", type=Path, required=True)
    ap.add_argument("--lessons", nargs="*")
    a = ap.parse_args()
    script = json.loads((ROOT / f"data/courses/{a.slug}/watch-listen/script.json").read_text())
    out = ROOT / f"public/courses/{a.slug}/media"
    out.mkdir(parents=True, exist_ok=True)
    tmp = a.work / "seg"
    tmp.mkdir(exist_ok=True)
    font = str(a.work / "manrope-800.ttf")
    timings = json.loads(a.out_json.read_text()) if a.out_json.exists() else {}

    for m in a.lessons or script:
        lesson = script[m]
        t, vtt, segments = 0.0, ["WEBVTT", ""], []
        for i, scene in enumerate(lesson["scenes"]):
            wav = a.work / f"a/v{m}_{i}.wav"
            spoken = seconds(wav)
            frames = round((spoken + GAP) * FPS)
            length = frames / FPS
            pic = fitted(a.work / f"img/{scene['img']}.png", scene)
            pic_path, strip_path = tmp / f"{m}_{i}.jpg", tmp / f"{m}_{i}_s.png"
            pic.save(pic_path, quality=94)
            strip(scene["key"], font).save(strip_path)
            if i == 0:
                poster = Image.new("RGB", (W, H), NAVY)
                poster.paste(strip(lesson["title"], font), (0, 0))
                poster.paste(pic.resize((W, H - STRIP)), (0, STRIP))
                poster.save(out / f"m{m}-poster.webp", quality=80)
            near, far = scene.get("zoom", [1.0, 1.08] if i % 2 == 0 else [1.08, 1.0])
            fx, fy = scene.get("focus", (0.5, 0.5))
            zoom = f"{near}+({far - near:.4f})*on/{frames}"
            move = (
                f"zoompan=z='{zoom}':x='(iw-iw/zoom)*{fx}':y='(ih-ih/zoom)*{fy}'"
                f":s={W}x{H - STRIP}:fps={FPS}"
            )
            source, moving, lead = pic_path, f"[0:v]{move}:d={frames}[p];", []
            if "clip" in scene:
                source = a.work / f"img/{scene['clip']}.mp4"
                cx, cy = scene.get("centre", (0.5, 0.5))
                wait = round(scene.get("clipStart", 0) * FPS)
                hold = 0 if "lead" in scene else wait
                moving = (
                    f"[0:v]scale={W * 2}:{(H - STRIP) * 2}:force_original_aspect_ratio=increase:flags=lanczos,"
                    f"crop={W * 2}:{(H - STRIP) * 2}:(iw-ow)*{cx}:(ih-oh)*{cy},setsar=1,fps={FPS},"
                    f"tpad=start_mode=clone:start={hold}:stop=-1:stop_mode=clone,{move}:d=1"
                )
                if "lead" in scene:
                    lead_path = tmp / f"{m}_{i}_lead.jpg"
                    fitted(a.work / f"img/{scene['lead']}.png", scene).save(lead_path, quality=94)
                    lead = ["-i", lead_path]
                    moving += f",trim=end_frame={frames - wait}[clip];[3:v]{move}:d={wait}[lead];[lead][clip]concat[p];"
                else:
                    moving += "[p];"
            elif "lead" in scene:
                wait = round(scene["leadSeconds"] * FPS)
                lead_path = tmp / f"{m}_{i}_lead.jpg"
                fitted(a.work / f"img/{scene['lead']}.png", scene).save(lead_path, quality=94)
                lead = ["-i", lead_path]
                moving = (
                    f"[3:v]{move}:d={wait}[lead];[0:v]{move}:d={frames - wait}[pic];"
                    "[lead][pic]concat[p];"
                )
            seg = tmp / f"{m}_{i}.mp4"
            run(
                "-i", source, "-i", strip_path, "-i", wav, *lead,
                "-filter_complex",
                f"{moving}color=c=0x041426:s={W}x{H}:r={FPS}[b];[b][p]overlay=0:{STRIP}:shortest=1[c];"
                f"[c][1]overlay=0:0,format=yuv420p[v];[2]aresample=44100,alimiter=limit=0.6:level=false,apad[a]",
                "-map", "[v]", "-map", "[a]", "-t", length,
                "-c:v", "libx264", "-preset", "medium", "-crf", "29", "-g", FPS * 2,
                "-c:a", "aac", "-b:a", "128k", "-ac", "1", seg,
            )
            segments.append(seg)
            for s, e, text in caption_lines(scene["say"], t, spoken, wav):
                vtt += [f"{stamp(s)} --> {stamp(e)}", text, ""]
            t += length
        listing = tmp / f"{m}.txt"
        listing.write_text("".join(f"file '{s}'\n" for s in segments))
        run("-f", "concat", "-safe", "0", "-i", listing, "-c", "copy", "-movflags", "+faststart", out / f"m{m}.mp4")
        (out / f"m{m}.vtt").write_text("\n".join(vtt))
        run("-i", a.work / f"a/l{m}.wav", "-c:a", "libmp3lame", "-b:a", "64k", "-ar", "44100", out / f"m{m}.mp3")
        cues = json.loads((a.work / f"a/l{m}.json").read_text())
        timings[m] = {
            "videoSeconds": round(t),
            "audioSeconds": round(seconds(a.work / f"a/l{m}.wav")),
            "starts": [c[0] for c in cues],
        }
        print(m, timings[m]["videoSeconds"], timings[m]["audioSeconds"], (out / f"m{m}.mp4").stat().st_size, flush=True)
    a.out_json.write_text(json.dumps(timings, indent=2))


if __name__ == "__main__":
    main()
