"""Web server: sessions, turns, speech and feedback."""
import logging
import re
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Literal

import httpx
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.exception_handlers import http_exception_handler
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import config, feedback, llm, persona, runlog, safety, speech
from .session import Session, Store

logging.basicConfig(level=logging.INFO)
logging.getLogger("httpx").setLevel(logging.WARNING)
store = Store()

# Her words can accept the shower even when the model's own label says she has not.
_WASH = r"(shower|wash|bath)"
SAYS_YES = re.compile(
    r"^((oh|well|yes|all right|alright|okay|ok|fine|very well|go on)[,.! ]*((then|dear|love)[,.! ]*)?)+$"
    r"|\blet's (go|get (it|this) (over|done)|have (the|that|a|my) " + _WASH + r")\b"
    r"|\bi'll (have|take|do|come for|go for) (the|that|a|my|your) " + _WASH + r"\b"
    r"|\b(you win|i'll do it|i'll come with you|take me to the " + _WASH + r")\b")
HOLDS_BACK = re.compile(r"\b(not|no|never|if|unless|might|maybe|perhaps|later|tomorrow|another day|when)\b|n't\b|\?")


def says_yes(reply: str) -> bool:
    """True if any sentence plainly accepts, with nothing in it that holds back."""
    low = reply.lower().replace("\u2019", "'")
    return any(SAYS_YES.search(p.strip()) and not HOLDS_BACK.search(p) for p in re.findall(r"[^.!?]+[.!?]*", low))


# Words that would break the scene. "You're very prompt, dear" is fine.
OFF_SCRIPT = re.compile(r"\b(?<!very )(?<!so )(?<!be )prompts?\b|\blanguage model\b|\bA\.?I\b")


def breaks_character(reply: str) -> bool:
    """True if she talks about prompts or AI, even just repeating the student's words."""
    return bool(OFF_SCRIPT.search(reply) or OFF_SCRIPT.search(reply.lower()))


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with httpx.AsyncClient(timeout=httpx.Timeout(20, connect=5)) as http:
        app.state.http = http
        yield


app = FastAPI(title="Margaret: care conversation practice", lifespan=lifespan)


def find(session_id: str) -> Session:
    s = store.sessions.get(session_id)
    if not s:
        raise HTTPException(404, "This session has expired. Please start a new one.")
    return s


@app.exception_handler(HTTPException)
async def record_error(request: Request, exc: HTTPException):
    s = store.sessions.get(request.path_params.get("session_id", ""))
    if s:
        runlog.write(s, "error", path=request.url.path.rsplit("/", 1)[-1], status=exc.status_code, detail=exc.detail)
    return await http_exception_handler(request, exc)


@app.get("/api/status")
def status():
    has_llm = bool(config.GEMINI_API_KEY or config.GROQ_API_KEY)
    has_stt = bool(config.DEEPGRAM_API_KEY or config.GROQ_API_KEY)
    missing = [] if config.OFFLINE else [n for n, ok in (("GEMINI_API_KEY or GROQ_API_KEY", has_llm),
                                                         ("DEEPGRAM_API_KEY or GROQ_API_KEY", has_stt)) if not ok]
    return {"offline": config.OFFLINE, "missing": missing, "run_log": config.RUN_LOG}


@app.post("/api/sessions")
def create_session():
    s = store.create()
    if not s:
        raise HTTPException(429, "Today's practice sessions are used up. Please try again tomorrow.")
    line = s.add("margaret", persona.OPENING, body="She looks up from her crossword")
    runlog.write(s, "start", offline=config.OFFLINE, line=line)
    return {"session": s.id, "line": line, **snapshot(s)}


def snapshot(s: Session) -> dict:
    r = s.relationship
    return {"status": s.status, "outcome": s.outcome, "crisis": s.distress == "crisis",
            "trainer": {"trust": r.trust, "mood": r.mood, "name": s.student_name, "memory": s.memory,
                        "usage": s.usage.report()}, "mood": r.mood}


def step_out(s: Session, level: str) -> dict:
    s.status, s.stepped_out = "paused", True
    s.student_lines[-1]["aside"] = True  # said as themselves, so never replayed to Margaret or assessed
    s.distress = "crisis" if "crisis" in (level, s.distress) else "clear"
    return s.add("app", safety.step_out_message(s.distress, config.TRAINER_CONTACT))


@app.post("/api/sessions/{session_id}/turn")
async def turn(request: Request, session_id: str, audio: UploadFile | None = File(None), text: str = Form("")):
    s, http = find(session_id), request.app.state.http
    if s.lock.locked():
        raise HTTPException(409, "Margaret is still answering.")
    async with s.lock:
        if s.status != "active":
            raise HTTPException(409, "The scene isn't running.")
        if len(s.student_lines) >= config.MAX_TURNS:
            raise HTTPException(409, "That's the end of this practice. Finish to see your feedback.")
        t0, wpm = time.perf_counter(), None
        if audio is not None:
            blob = await audio.read(config.MAX_AUDIO_BYTES + 1)
            if len(blob) > config.MAX_AUDIO_BYTES:
                raise HTTPException(413, "That recording is too long. Try a shorter one.")
            try:
                mime = (audio.content_type or "audio/webm").split(";")[0]
                text, seconds = await speech.transcribe(http, blob, mime, s.usage)
            except speech.SpeechUnavailable:
                raise HTTPException(503, "I couldn't turn that into text. Try again, or type instead.")
            words = len(text.split())
            if words >= 8 and seconds > 1:
                wpm = round(words / seconds * 60)
        text = text.strip()[:1500]
        if not text:
            raise HTTPException(422, "I didn't catch any words. Hold the button while you speak.")
        t1 = time.perf_counter()

        level = safety.check(text)
        said = {"signals": [], "wpm": wpm}
        change, notice = 0, ""
        if level in ("crisis", "clear"):
            student = s.add("student", text, **said)
            line = step_out(s, level)
        else:
            try:
                data = await llm.ask(http, persona.SYSTEM, persona.turn_prompt(s, text, wpm),
                                     persona.TURN_SCHEMA, s.usage, s, text)
            except llm.LLMUnavailable:
                if level != "unclear":  # nothing is saved, so the student can simply try again
                    raise HTTPException(503, "Margaret can't answer right now. Please try that again in a moment.")
                data = {"distress": "genuine"}  # cannot judge it, so take the safe option
            student = s.add("student", text, **said)
            if data["distress"] in ("genuine", "crisis"):
                line = step_out(s, "crisis" if data["distress"] == "crisis" else "clear")
            else:
                line, change = margaret_replies(s, student, data)
                if data["distress"] == "possible" or level == "unclear":
                    notice = f"Take your time. You can pause here, or speak to {config.TRAINER_CONTACT} whenever you like."
        t2 = time.perf_counter()
        out = {"student": student, "line": line, "notice": notice, **snapshot(s), "change": change,
               "ms": {"listen": round((t1 - t0) * 1000), "think": round((t2 - t1) * 1000)}}
        runlog.write(s, "turn", input="voice" if audio is not None else "typed", **out)
        return out


def margaret_replies(s: Session, student: dict, data: dict) -> tuple[dict, int]:
    rel = s.relationship
    was_allowed = rel.may_agree
    change = rel.apply(data["signals"])
    student["signals"] = data["signals"]
    s.remember(data["student_name"], data["new_memory"])
    reply, outcome, body = data["reply"], data["outcome"], data["body_language"]
    if not (was_allowed and rel.wary_turns == 0) and (outcome == "agreed" or says_yes(reply)):
        # The model gave in too early, or under pressure. She does not consent that way.
        outcome = "undecided"
        if rel.wary_turns:
            reply, body = "I haven't made up my mind, dear. Don't rush me.", "She shakes her head"
        else:
            reply, body = "I haven't made up my mind yet, dear. Let me think about it.", "She hesitates"
    if breaks_character(reply):
        reply, body = "I don't know what you mean by that, dear. Are you feeling all right?", "She looks puzzled"
    s.outcome = outcome
    return s.add("margaret", reply or "Hmm. Say that again, dear?", body=body), change


@app.post("/api/sessions/{session_id}/resume")
async def resume(session_id: str):
    s = find(session_id)
    async with s.lock:
        if s.status != "paused" or s.distress == "crisis":
            raise HTTPException(409, "This session can't be resumed.")
        s.status, s.distress = "active", ""
        runlog.write(s, "resume")
        return {"line": s.add("margaret", "There you are, dear. Take your time. I'm not going anywhere.",
                              body="She smiles gently"), **snapshot(s),
                "notice": "You can keep practising, but this session won't be marked. Start a new one if you want full feedback."}


@app.get("/api/sessions/{session_id}/speech/{line_id}")
async def line_audio(request: Request, session_id: str, line_id: int):
    s = find(session_id)
    # Only lines the app itself produced can be spoken, so this is not an open text to speech service.
    if not 0 <= line_id < len(s.lines) or s.lines[line_id]["who"] == "student":
        raise HTTPException(404, "No such line.")
    line, t0 = s.lines[line_id], time.perf_counter()
    try:
        audio = await speech.speak(request.app.state.http, line["text"], line["who"], s.usage)
    except speech.SpeechUnavailable:
        raise HTTPException(503, "Voice unavailable.")
    runlog.write(s, "voice", line=line_id, ms=round((time.perf_counter() - t0) * 1000))
    return StreamingResponse(audio, media_type="application/octet-stream", headers={"Cache-Control": "no-store"})


class Heard(BaseModel):
    line: int = Field(ge=0)
    ms: int = Field(ge=0, le=600_000)
    voice: Literal["app", "browser"]


@app.post("/api/sessions/{session_id}/heard", status_code=204)
def heard(session_id: str, h: Heard):
    """The page reports how long the student waited to hear the reply."""
    runlog.write(find(session_id), "heard", **h.model_dump())


@app.post("/api/sessions/{session_id}/end")
async def end(request: Request, session_id: str):
    s = find(session_id)
    async with s.lock:
        if s.feedback is None:
            s.feedback = await feedback.build(request.app.state.http, s)
            s.status = "ended"
            runlog.write(s, "end", turns=len(s.student_lines), stepped_out=s.stepped_out, feedback=s.feedback)
        return s.feedback


class FreshFiles(StaticFiles):
    """Makes the browser check for a newer page each time, so it never runs an old copy."""
    def file_response(self, *args, **kwargs):
        r = super().file_response(*args, **kwargs)
        r.headers["Cache-Control"] = "no-cache"
        return r


app.mount("/", FreshFiles(directory=Path(__file__).parent.parent / "static", html=True))
