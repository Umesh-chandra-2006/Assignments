"""End-of-session feedback, with checks on what the language model says."""
from . import config, llm, persona

AREAS = ("communication", "consent", "dignity")
# If one of these happened, that area cannot be rated Strong, whatever the model says.
BLOCKS_STRONG = {
    "communication": {"rushed", "commanded", "dismissed_feelings"},
    "consent": {"commanded", "ignored_refusal", "threatened", "deceived"},
    "dignity": {"patronising", "dismissed_feelings", "threatened", "deceived"},
}
SERIOUS = {"consent": {"threatened", "deceived", "ignored_refusal"}, "dignity": {"threatened"}}
FALLBACK = {
    "communication": ({"listened", "explained_reason", "greeted_warmly"}, "You took time to talk with Margaret and explain.",
                      "Slow down and ask one open question at a time.", "What's worrying you about it this morning?"),
    "consent": ({"asked_permission", "offered_choice", "respected_refusal"}, "You gave Margaret a real say in what happened.",
                "Offer choices she can say no to, and accept the answer.", "Would you like it now, later, or not today?"),
    "dignity": ({"acknowledged_feelings", "reassured_privacy"}, "You showed Margaret that her feelings and privacy matter.",
                "Name how she might feel, and explain how you'll protect her privacy.",
                "I'll keep you covered with a warm towel the whole time."),
}


async def build(http, session) -> dict:
    base = {"trust_history": session.relationship.history, "outcome": session.outcome, "usage": None}
    if session.stepped_out:
        result = {"kind": "support", "summary": "Part of this session became hard for you, and it's completely fine to stop. It isn't assessed.",
                  "next": f"Please talk to {config.TRAINER_CONTACT} about how it went. You can try again whenever you feel ready."}
    elif len(session.student_lines) < 2:
        result = {"kind": "short", "summary": "This one was too short to give fair feedback. "
                                              "Try a longer chat with Margaret, at least a few turns each."}
    else:
        try:
            data = await llm.ask(http, persona.FEEDBACK_SYSTEM, persona.feedback_prompt(session),
                                 persona.FEEDBACK_SCHEMA, session.usage, session)
            result = {"kind": "full", **check(data, session)}
        except llm.LLMUnavailable:
            result = {"kind": "full", **from_labels(session)}
    return {**base, **result, "usage": session.usage.report()}


def check(data: dict, session) -> dict:
    seen = set(session.relationship.seen)
    for name in AREAS:
        area = data[name]
        if not session.student_said(area["quote"]):
            area["quote"] = ""  # never show words the student did not say
        if SERIOUS.get(name, set()) & seen:
            area["rating"] = "Needs work"
        elif area["rating"] == "Strong" and BLOCKS_STRONG[name] & seen:
            area["rating"] = "Developing"
    return data


def from_labels(session) -> dict:
    """Plain feedback from the recorded labels, used when no language model is reachable."""
    seen = set(session.relationship.seen)
    out = {"summary": "The feedback service was unavailable, so this is a simpler summary based on what the app noticed as you talked."}
    for name, (good, praise, improve, say) in FALLBACK.items():
        hit, bad = good & seen, BLOCKS_STRONG[name] & seen
        quote = next((l["text"] for l in session.student_lines if good & set(l.get("signals", []))), "")
        out[name] = {"rating": "Needs work" if bad and not hit or SERIOUS.get(name, set()) & seen else
                     "Strong" if len(hit) >= 2 and not bad else "Developing",
                     "strength": praise if hit else "The app didn't pick up a clear strength here this time.",
                     "quote": quote, "improve": improve, "try_saying": say}
    return out
