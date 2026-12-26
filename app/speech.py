"""Speech to text and text to speech. Audio is passed through and never stored."""
import logging

import httpx

from . import config

log = logging.getLogger("margaret.speech")
DG = "https://api.deepgram.com/v1"


class SpeechUnavailable(Exception):
    pass


async def _send(http: httpx.AsyncClient, make_request, **kwargs) -> httpx.Response:
    """Send, and try once more if Deepgram had already closed the idle connection being reused."""
    try:
        return await http.send(make_request(), **kwargs)
    except (httpx.RemoteProtocolError, httpx.ReadError, httpx.WriteError):
        log.info("Deepgram connection was closed, trying again")
        return await http.send(make_request(), **kwargs)


async def transcribe(http: httpx.AsyncClient, audio: bytes, mime: str, usage) -> tuple[str, float]:
    """Return (text, seconds). Deepgram first, then Groq Whisper."""
    if config.DEEPGRAM_API_KEY:
        try:
            r = await _send(http, lambda: http.build_request(
                "POST", f"{DG}/listen", content=audio,
                params={"model": config.STT_MODEL, "language": "en", "smart_format": "true", "keyterm": "Margaret"},
                headers={"Authorization": f"Token {config.DEEPGRAM_API_KEY}", "Content-Type": mime}))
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


async def speak(http: httpx.AsyncClient, text: str, who: str, usage):
    """Return raw sound (24 kHz, 16-bit, mono) as it arrives, so she starts sooner. MP3 often came
    only once the whole file was ready. Waits for the first chunk, so a
    failure is known before playing starts and the page can fall back to the browser's voice."""
    if not config.DEEPGRAM_API_KEY:
        raise SpeechUnavailable
    voice = config.MARGARET_VOICE if who == "margaret" else config.NEUTRAL_VOICE
    r = None
    try:
        r = await _send(http, lambda: http.build_request(
            "POST", f"{DG}/speak", json={"text": text},
            params={"model": voice, "encoding": "linear16", "container": "none", "sample_rate": "24000",
                    "speed": "0.92" if who == "margaret" else "1"},  # she speaks a little slower
            headers={"Authorization": f"Token {config.DEEPGRAM_API_KEY}"}), stream=True)
        r.raise_for_status()
        chunks = r.aiter_bytes()
        first = await anext(chunks)
    except (httpx.HTTPError, StopAsyncIteration) as e:
        log.warning("Deepgram speech failed: %s", type(e).__name__)
        if r:
            await r.aclose()
        raise SpeechUnavailable from e
    usage.add_tts(len(text))

    async def audio():
        try:
            yield first
            async for chunk in chunks:
                yield chunk
        except httpx.HTTPError as e:
            log.warning("Deepgram speech stopped early: %s", type(e).__name__)
        finally:
            await r.aclose()
    return audio()
