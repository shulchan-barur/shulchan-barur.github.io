"""Transcribe one podcast lesson to timed text, to find where each siman starts."""
import json, subprocess, sys, time, urllib.request

import numpy as np
from faster_whisper import WhisperModel

ep, part = int(sys.argv[1]), sys.argv[2]
lesson = next(e for e in json.load(open("data/podcast.json", encoding="utf-8")) if e["ep"] == ep and e["part"] == part)
req = urllib.request.Request(lesson["audio"], headers={"User-Agent": "Mozilla/5.0"})
with urllib.request.urlopen(req) as r, open("audio.bin", "wb") as f:
    f.write(r.read())
pcm = subprocess.run(["ffmpeg", "-v", "error", "-i", "audio.bin", "-ac", "1", "-ar", "16000", "-f", "s16le", "-"], capture_output=True, check=True).stdout
audio = np.frombuffer(pcm, np.int16).astype(np.float32) / 32768
t = time.time()
model = WhisperModel("ivrit-ai/whisper-large-v3-turbo-ct2", device="cpu", compute_type="int8", cpu_threads=4)
print("model loaded", round(time.time() - t), "s", flush=True)
t = time.time()
segments, info = model.transcribe(audio, language="he", beam_size=1, vad_filter=True, condition_on_previous_text=False)
lines = [f"{int(s.start)//60}:{int(s.start)%60:02}|{s.text.strip()}" for s in segments]
took = time.time() - t
head = f"# {lesson['title']} | audio {info.duration:.0f}s | transcribed in {took:.0f}s | {took/info.duration:.2f}x"
open(f"transcript-{part}-{ep}.txt", "w", encoding="utf-8").write("\n".join([head, *lines]) + "\n")
print(head)
