"""Transcribe one lesson from tools/batch.json to SRT, to find where each siman starts."""
import json, os, subprocess, sys, time, urllib.request

import numpy as np
from faster_whisper import WhisperModel

name = sys.argv[1]
url = next(e["url"] for e in json.load(open("tools/batch.json")) if e["name"] == name)
req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
with urllib.request.urlopen(req) as r, open("audio.bin", "wb") as f:
    f.write(r.read())
pcm = subprocess.run(["ffmpeg", "-v", "error", "-i", "audio.bin", "-ac", "1", "-ar", "16000", "-f", "s16le", "-"], capture_output=True, check=True).stdout
audio = np.frombuffer(pcm, np.int16).astype(np.float32) / 32768


def stamp(s):
    ms = round(s * 1000)
    return f"{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02},{ms % 1000:03}"


model = WhisperModel("ivrit-ai/whisper-large-v3-turbo-ct2", device="cpu", compute_type="int8", cpu_threads=4)
t = time.time()
segments, info = model.transcribe(audio, language="he", beam_size=1, vad_filter=True, condition_on_previous_text=False)
srt = "".join(f"{i}\n{stamp(s.start)} --> {stamp(s.end)}\n{s.text.strip()}\n\n" for i, s in enumerate(segments, 1))
os.makedirs("transcripts", exist_ok=True)
open(f"transcripts/{name}.srt", "w", encoding="utf-8").write(srt)
print(f"{name}: audio {info.duration:.0f}s, transcribed in {time.time() - t:.0f}s")
