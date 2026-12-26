"""One practice conversation, held in memory only."""
import asyncio
import re
import secrets
import time
from collections import defaultdict
from dataclasses import dataclass, field

from . import config
from .engine import Relationship


@dataclass
class Usage:
    stt_seconds: dict = field(default_factory=lambda: defaultdict(float))
    tts_chars: int = 0
    tokens: dict = field(default_factory=lambda: defaultdict(lambda: [0, 0]))
    llm_calls: int = 0

    def add_stt(self, provider, seconds):
        self.stt_seconds[provider] += seconds

    def add_tts(self, chars):
        self.tts_chars += chars

    def add_llm(self, provider, tokens_in, tokens_out):
        self.tokens[provider][0] += tokens_in
        self.tokens[provider][1] += tokens_out
        self.llm_calls += 1

    def report(self) -> dict:
        stt = sum(s / 60 * config.PRICE_STT_PER_MIN[p] for p, s in self.stt_seconds.items())
        tts = self.tts_chars / 1000 * config.PRICE_TTS_PER_1K_CHARS
        llm = sum(i / 1e6 * config.PRICE_LLM_PER_1M[p][0] + o / 1e6 * config.PRICE_LLM_PER_1M[p][1]
                  for p, (i, o) in self.tokens.items())
        return {"stt_seconds": round(sum(self.stt_seconds.values()), 1), "tts_chars": self.tts_chars,
                "tokens_in": sum(t[0] for t in self.tokens.values()), "tokens_out": sum(t[1] for t in self.tokens.values()),
                "llm_calls": self.llm_calls, "usd": {"stt": round(stt, 5), "tts": round(tts, 5), "llm": round(llm, 5),
                                                     "total": round(stt + tts + llm, 5)}}


@dataclass
class Session:
    id: str = field(default_factory=lambda: secrets.token_urlsafe(16))
    started: float = field(default_factory=time.time)
    lines: list = field(default_factory=list)
    relationship: Relationship = field(default_factory=Relationship)
    usage: Usage = field(default_factory=Usage)
    student_name: str = ""
    memory: list = field(default_factory=list)
    outcome: str = "undecided"
    status: str = "active"  # active, paused (stepped out), ended
    distress: str = ""  # "", clear, crisis
    stepped_out: bool = False  # stays true after resuming, so the session is never assessed
    feedback: dict | None = None
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)

    def add(self, who: str, text: str, **extra) -> dict:
        line = {"id": len(self.lines), "who": who, "text": text, **extra}
        self.lines.append(line)
        return line

    @property
    def student_lines(self) -> list:
        return [l for l in self.lines if l["who"] == "student" and not l.get("aside")]

    def remember(self, name: str, fact: str):
        if name and len(name) <= 40:
            self.student_name = name
        if fact and fact not in self.memory:
            self.memory = [*self.memory, fact[:160]][-12:]

    def student_said(self, quote: str) -> bool:
        def norm(s):
            return " ".join(re.findall(r"[a-z0-9]+", s.lower().replace("\u2019", "'").replace("'", "")))
        q = norm(quote)
        return bool(q) and any(q in norm(l["text"]) for l in self.student_lines)


class Store:
    def __init__(self):
        self.sessions: dict[str, Session] = {}
        self.day, self.count = "", 0

    def create(self) -> Session | None:
        now = time.time()
        self.sessions = {k: s for k, s in self.sessions.items() if now - s.started < config.SESSION_TTL_SECONDS}
        today = time.strftime("%Y-%m-%d")
        if today != self.day:
            self.day, self.count = today, 0
        if self.count >= config.MAX_SESSIONS_PER_DAY:
            return None
        self.count += 1
        s = Session()
        self.sessions[s.id] = s
        return s
