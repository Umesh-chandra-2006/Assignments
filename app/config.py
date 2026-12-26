"""Settings from the environment, plus the paid rates used to estimate cost."""
import os

from dotenv import load_dotenv

load_dotenv()


def env(name: str, default: str = "") -> str:
    return (os.getenv(name) or default).strip()


DEEPGRAM_API_KEY = env("DEEPGRAM_API_KEY")
GEMINI_API_KEY = env("GEMINI_API_KEY")
GROQ_API_KEY = env("GROQ_API_KEY")
OFFLINE = env("OFFLINE_TEST_MODE", "0") == "1"
RUN_LOG = env("RUN_LOG", "0") == "1"  # see app/runlog.py

STT_MODEL = env("STT_MODEL", "nova-3")
GEMINI_MODEL = env("GEMINI_MODEL", "gemini-3.5-flash-lite")
GROQ_MODEL = env("GROQ_MODEL", "openai/gpt-oss-120b")
GROQ_STT_MODEL = env("GROQ_STT_MODEL", "whisper-large-v3-turbo")
MARGARET_VOICE = env("MARGARET_VOICE", "aura-2-pandora-en")
NEUTRAL_VOICE = env("NEUTRAL_VOICE", "aura-2-vesta-en")

TRAINER_CONTACT = env("TRAINER_CONTACT", "your trainer or placement supervisor")
MAX_SESSIONS_PER_DAY = int(env("MAX_SESSIONS_PER_DAY", "40"))
MAX_TURNS = 30
MAX_AUDIO_BYTES = 4 * 1024 * 1024
SESSION_TTL_SECONDS = 60 * 60

# USD paid list prices, checked 25 December 2026. Check them again before quoting.
# Deepgram: Nova-3 pre-recorded plus the keyterm add-on that app/speech.py uses.
PRICE_STT_PER_MIN = {"deepgram": 0.0043 + 0.0013, "groq": 0.04 / 60}
PRICE_TTS_PER_1K_CHARS = 0.030
PRICE_LLM_PER_1M = {"gemini": (0.30, 2.50), "groq": (0.33, 0.71), "offline": (0, 0)}
