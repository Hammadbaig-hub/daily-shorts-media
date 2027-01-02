#!/usr/bin/env python3
"""Free Urdu narration with Microsoft's neural Urdu (Pakistan) voice via edge-tts.

Runs inside the GitHub Actions workflow (the cloud sandbox can't reach the
service). Used when ELEVENLABS_API_KEY is not set. Writes the same files as
eleven_tts.py: <job>/seg{k}.mp3 and <job>/seg{k}.json, with per-character start
times built from the word boundaries, so captions stay word-synced.

Usage: python3 edge_voice.py voice/<date>
Env: EDGE_VOICE (default ur-PK-AsadNeural, male), EDGE_RATE (default +0%).
"""
import asyncio
import json
import os
import sys

import edge_tts

VOICE = os.environ.get("EDGE_VOICE") or "ur-PK-AsadNeural"
RATE = os.environ.get("EDGE_RATE") or "+0%"


async def synth(text, mp3, rate=RATE):
    comm = edge_tts.Communicate(text, VOICE, rate=rate, boundary="WordBoundary")
    bounds = []
    with open(mp3, "wb") as fh:
        async for ch in comm.stream():
            if ch["type"] == "audio":
                fh.write(ch["data"])
            elif ch["type"] == "WordBoundary":
                bounds.append((ch["offset"] / 1e7, ch["text"]))
    return bounds


def char_starts(text, bounds):
    """Start time for every character: the start of the spoken word it belongs to."""
    # locate each boundary word in the text, in order
    marks, pos = [], 0
    for t, w in bounds:
        i = text.find(w, pos)
        if i < 0:
            continue
        marks.append((i, t))
        pos = i + len(w)
    if not marks:
        return None
    starts, m = [], 0
    for i in range(len(text)):
        while m + 1 < len(marks) and marks[m + 1][0] <= i:
            m += 1
        starts.append(marks[m][1] if i >= marks[0][0] else 0.0)
    return starts


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    job = sys.argv[1]
    spec = json.load(open(os.path.join(job, "segments.json"), encoding="utf-8"))
    segs = spec["segments"]
    # EDGE_RATE repo variable wins; else the job's own rate (tips style = a little slower, clearer)
    rate = os.environ.get("EDGE_RATE") or spec.get("rate") or "+0%"
    for k, s in enumerate(segs):
        text = s["text"]
        mp3 = os.path.join(job, f"seg{k}.mp3")
        bounds = asyncio.run(synth(text, mp3, rate))
        st = char_starts(text, bounds)
        meta = {"text": text, "voice": VOICE, "model": "edge-tts"}
        if st:
            meta["alignment"] = {"characters": list(text), "character_start_times_seconds": st}
        with open(os.path.join(job, f"seg{k}.json"), "w", encoding="utf-8") as fh:
            json.dump(meta, fh, ensure_ascii=False)
        print(f"seg{k}: {len(text)} chars, {len(bounds)} words ok", flush=True)
    open(os.path.join(job, "engine.txt"), "w").write(f"edge-tts {VOICE} rate {rate}\n")


if __name__ == "__main__":
    main()
