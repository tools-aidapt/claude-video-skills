"""Narration for a walkthrough project with Kokoro (local, free). Default voice: af_heart, the Aidapt
standard approved for all demo videos on 2026-12-16.

Reads <project>/voice/script.txt (written by prep-voice.mjs: one clip per line, "---" between scenes,
"#" notes) and writes voice/NNN.wav plus voice/manifest.csv in the same shape the timeline reads.
Existing clips are kept unless --force or the line text changed. Takes a few seconds per line on CPU.

Usage:
  <kokoro python> -I voice-kokoro.py <project> [--voice af_heart] [--speed 1.0] [--only 3,7] [--force]
The Kokoro venv and models: see SKILL.md (KOKORO_PY, KOKORO_MODELS).
"""
from __future__ import annotations

import argparse
import csv
import os
import sys
from pathlib import Path


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("project", type=Path)
    ap.add_argument("--voice", default="af_heart")
    ap.add_argument("--speed", type=float, default=1.0)
    ap.add_argument("--lang", default="en-us")
    ap.add_argument("--models", type=Path, default=Path(os.environ.get("KOKORO_MODELS", "C:/models/kokoro")))
    ap.add_argument("--only", default="")
    ap.add_argument("--force", action="store_true")
    a = ap.parse_args()

    try:
        from kokoro_onnx import Kokoro
        import soundfile as sf
    except ImportError:
        sys.exit("kokoro-onnx and soundfile are not installed for this Python. See SKILL.md, Kokoro setup.")

    vdir = a.project / "voice"
    script = vdir / "script.txt"
    if not script.exists():
        sys.exit(f"{script} not found. Run: node prep-voice.mjs <project>")
    lines = [l.strip() for l in script.read_text(encoding="utf-8").splitlines()]
    lines = [l for l in lines if l and not l.startswith("#") and l != "---"]

    man_path = vdir / "manifest.csv"
    old = {}
    if man_path.exists():
        with man_path.open(encoding="utf-8", newline="") as f:
            for r in csv.DictReader(f):
                old[r["clip"]] = r

    only = {int(x) for x in a.only.split(",") if x.strip()}
    k = Kokoro(str(a.models / "kokoro-v1.0.onnx"), str(a.models / "voices-v1.0.bin"))
    rows = []
    made = 0
    for i, text in enumerate(lines, 1):
        cid = f"{i:03d}"
        wav = vdir / f"{cid}.wav"
        prev = old.get(cid)
        keep = wav.exists() and prev and prev.get("text") == text and prev.get("voice") == a.voice and not a.force and (not only or i not in only)
        if only and i not in only and wav.exists():
            keep = True
        if keep:
            rows.append(prev)
            continue
        samples, sr = k.create(text, voice=a.voice, speed=a.speed, lang=a.lang)
        sf.write(str(wav), samples, sr)
        secs = round(len(samples) / sr, 2)
        rows.append({"clip": cid, "seconds": secs, "words": len(text.split()), "flag": "", "heard": "", "text": text, "voice": a.voice})
        made += 1
        print(f"{cid} {secs:5.2f}s  {text[:70]}")
    with man_path.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["clip", "seconds", "words", "flag", "heard", "text", "voice"])
        w.writeheader()
        for r in rows:
            w.writerow({k2: r.get(k2, "") for k2 in w.fieldnames})
    print(f"done: {made} new, {len(rows) - made} kept, voice {a.voice}")


if __name__ == "__main__":
    main()
