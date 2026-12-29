"""Make spoken test answers with Kokoro, a local open-source TTS.

Run from evaluation/audio:  .venv/Scripts/python make_answers.py [clip names]
The voices are Kokoro's Hindi speakers reading English. They are synthetic, not real students.
"""
import json
import sys
from pathlib import Path

import numpy as np
import soundfile
from kokoro_onnx import Kokoro

HERE = Path(__file__).parent
OUT = HERE / "wav" / "tts"
OUT.mkdir(parents=True, exist_ok=True)
kokoro = Kokoro(str(HERE / "models/kokoro-v1.0.int8.onnx"), str(HERE / "models/voices-v1.0.bin"))


def say(text, voice):
    # " ... " in the text marks a 3-second pause.
    parts = []
    for i, piece in enumerate(text.split(" ... ")):
        if i > 0:
            parts.append(np.zeros(3 * 24000, dtype=np.float32))
        samples, rate = kokoro.create(piece, voice=voice, speed=1.0, lang="en-gb", trim=False)
        assert rate == 24000
        parts.append(samples)
    return np.concatenate(parts)


def add_noise(samples, snr_db):
    # Low rumbling noise, like a fan, at a fixed level below the voice.
    rng = np.random.default_rng(1)
    noise = np.convolve(rng.standard_normal(len(samples) + 50), np.ones(50) / 50, "valid")[: len(samples)]
    voice_power = np.mean(samples[np.abs(samples) > 0.01] ** 2)
    noise *= np.sqrt(voice_power / 10 ** (snr_db / 10) / np.mean(noise**2))
    return np.clip(samples + noise, -1, 1).astype(np.float32)


for clip in json.loads((HERE / "answers.json").read_text(encoding="utf-8")):
    if sys.argv[1:] and clip["name"] not in sys.argv[1:]:
        continue
    samples = say(clip["speak"], clip["voice"])
    if clip.get("snr_db") is not None:
        samples = add_noise(samples, clip["snr_db"])
    soundfile.write(OUT / f"{clip['name']}.wav", samples, 24000, subtype="PCM_16")
    print(clip["name"], round(len(samples) / 24000, 1), "seconds")
