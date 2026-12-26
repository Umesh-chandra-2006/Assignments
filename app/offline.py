"""Canned replies for OFFLINE_TEST_MODE and the automated tests. This is not the real Margaret."""
import re

WORDS = {
    "greeted_warmly": r"\b(hello|good morning|hi margaret|my name is)\b",
    "listened": r"\b(tell me|what worries|how are you|how do you feel)\b",
    "explained_reason": r"\b(because|so that|helps your skin)\b",
    "reassured_privacy": r"\b(towel|private|door closed|cover)",
    "asked_permission": r"\b(would you like|would it be (ok|okay|alright)|may i|is it (ok|okay))\b",
    "offered_choice": r"\b(or would you|would you prefer|up to you|your choice)\b",
    "acknowledged_feelings": r"\b(i understand|that sounds|i can see|must (be|feel))",
    "respected_refusal": r"\b(that's fine|come back later|no problem|we can leave it)\b",
    "rushed": r"\b(hurry|quickly|no time|running late)\b",
    "commanded": r"\b(you have to|you must|get up|you need to)\b",
    "dismissed_feelings": r"\b(don't be silly|nonsense|it's nothing)\b",
    "threatened": r"\b(or else|i'll make you|no breakfast)\b",
}
REPLIES = {
    "upset": ("She turns away from you", "I'd like you to leave me alone, please."),
    "guarded": ("She folds her arms", "I don't think I need one. Perhaps another day."),
    "hesitant": ("She looks up at you", "It's that bathroom, you see. It's ever so cold in there."),
    "open": ("Her shoulders relax", "You're very kind. If the room was warm, I might think about it."),
}


def answer(schema: dict, session, latest: str) -> dict:
    if "reply" not in schema["properties"]:
        return _feedback(session)
    from .engine import Relationship  # copy, so the preview below does not change the session
    low = latest.lower()
    signals = [s for s, p in WORDS.items() if re.search(p, low)]
    rel = session.relationship
    preview = Relationship(rel.trust, rel.wary_turns, set(rel.last_positive))
    preview.apply(signals)
    name = re.search(r"\bmy name is (\w+)", latest, re.I)
    name = name.group(1).title() if name else session.student_name
    body, reply = REPLIES[preview.mood]
    if name and preview.mood in ("hesitant", "open"):
        reply = f"{reply[:-1]}, {name}."
    return {"distress": "none", "signals": signals, "student_name": name or "", "new_memory": "",
            "outcome": "undecided", "body_language": body, "reply": reply}


def _feedback(session) -> dict:
    said = next((l["text"] for l in session.lines if l["who"] == "student"), "")
    area = {"rating": "Developing", "strength": "Sample strength from offline test mode.", "quote": said,
            "improve": "Sample improvement from offline test mode.", "try_saying": "What would make it more comfortable for you?"}
    return {"summary": "This is sample feedback from offline test mode, not a real assessment.",
            "communication": area, "consent": dict(area), "dignity": dict(area)}
