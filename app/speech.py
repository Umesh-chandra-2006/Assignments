"""Speech to text and text to speech. Audio is passed through and never stored."""
import logging

import httpx

from . import config

log = logging.getLogger("margaret.speech")
DG = "https://api.deepgram.com/v1"


class SpeechUnavailable(Exception):
    pass


async def transcribe(http: httpx.AsyncClient, audio: bytes, mime: str, usage) -> tuple[str, float]:
    """Return (text, seconds). Deepgram first, then Groq Whisper."""
    if config.DEEPGRAM_API_KEY:
        try:
            r = await http.post(f"{DG}/listen", params={"model": config.STT_MODEL, "language": "en", "smart_format": "true",
                                                        "keyterm": "Margaret"},
                                content=audio, headers={"Authorization": f"Token {config.DEEPGRAM_API_KEY}", "Content-Type": mime})
            r.raise_for_status()
            data = r.json()
            seconds = float(data["metadata"]["duration"])
            usage.add_stt("deepgram", seconds)
            return data["results"]["channels"][0]["alternatives"][0]["transcript"].strip(), seconds
        except (httpx.HTTPError, KeyError, IndexError, ValueError) as e:
            log.warning("Deepgram transcription failed: %s", type(e).__name__)
    if config.GROQ_API_KEY:
        try:
            ext = "mp4" if "mp4" in mime else "ogg" if "ogg" in mime else "webm"
            r = await http.post("https://api.groq.com/openai/v1/audio/transcriptions",
                                data={"model": config.GROQ_STT_MODEL, "language": "en", "response_format": "verbose_json"},
                                files={"file": (f"speech.{ext}", audio, mime)},
                                headers={"Authorization": f"Bearer {config.GROQ_API_KEY}"})
            r.raise_for_status()
            data = r.json()
            seconds = float(data.get("duration") or 0)
            usage.add_stt("groq", seconds)
            return data["text"].strip(), seconds
        except (httpx.HTTPError, KeyError, ValueError) as e:
            log.warning("Groq transcription failed: %s", type(e).__name__)
    raise SpeechUnavailable


async def speak(http: httpx.AsyncClient, text: str, who: str, usage) -> bytes:
    """Return MP3 audio. The page falls back to the browser's voice if this fails."""
    if not config.DEEPGRAM_API_KEY:
        raise SpeechUnavailable
    voice = config.MARGARET_VOICE if who == "margaret" else config.NEUTRAL_VOICE
    try:
        r = await http.post(f"{DG}/speak", params={"model": voice, "encoding": "mp3"}, json={"text": text},
                            headers={"Authorization": f"Token {config.DEEPGRAM_API_KEY}"})
        r.raise_for_status()
    except httpx.HTTPError as e:
        log.warning("Deepgram speech failed: %s", type(e).__name__)
        raise SpeechUnavailable from e
    usage.add_tts(len(text))
    return r.content
