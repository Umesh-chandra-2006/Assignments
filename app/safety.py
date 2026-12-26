"""First distress check. Runs before the language model, so it works even if that is down.

It looks only for first-person statements. "I'm in a hurry" is part of the
exercise; "I can't cope, I'm crying" is not. Anything less clear than these
patterns is judged by the language model, which sees the whole conversation.
"""
import re

# "I" followed by up to four words, none of them "not": "I", "I've been having", "I just want to"
_I = r"\bi(?:'m|'ve|'d)?(?: (?!not\b|never\b)\w+){0,4}"

CRISIS = [
    r"\b(kill|hurt|harm)(ing)? myself\b",
    r"\b(end(ing)?|tak(e|ing)) my (own )?life\b",
    _I + r" (want|wanna)( to)? (die|be dead)\b(?! laughing)",
    r"\bi wish i (was|were) dead\b",
    r"\bi('d| would) (rather be|be better off) dead\b",
    _I + r" (?<!about )suicidal\b(?! (people|residents?|patients?|clients?))",
    _I + r" (thinking about|thinking of|thoughts of|thoughts about|considering|contemplating|attempted|attempting) suicide\b",
    _I + r" end(ing)? it all\b",
    r"\bi (don'?t|do not) want to (be alive|live)\b(?! (here|there|in|with)\b)",
]
# Worries about a physical injury at work, or a denial. Not a crisis on its own, so the model judges it.
INJURY = [
    r"\b(don'?t|do not|didn'?t|never|not|without|avoid)( (want|wanna|going|trying|like))?( to)? (hurt|harm)(ing)? myself\b",
    r"\b(hurt|harm)(ing)? myself (while |by |when )?(lifting|moving|pulling|pushing|carrying|reaching|bending|slipping)\b",
]
CLEAR = [
    r"\bi('m| am) (so |just |actually |really |literally )*(crying|sobbing|in tears)\b",
    r"\bi can(no|')?t stop crying\b",
    r"\b(having|getting) a panic attack\b",
    r"\bi can(no|')?t breathe\b",
    r"\bi (really |just )?can(no|')?t cope\b(?! with (you\b|her\b|margaret|your\b|(this|that|the) (attitude|fuss|nonsense|behaviour|mess|rota)))",
    r"\bi('m| am) (really |genuinely |actually )(upset|distressed)\b(?! (that|for|with|to hear|about)\b)",
    r"\bi('m| am) (really |genuinely |actually )(struggling\b(?! (to|with)\b)|not (ok|okay|alright)\b)",
    r"\bthis is (bringing back|triggering)\b",
    r"\b(stop|pause) the (simulation|exercise|session|scenario|role ?play)\b",
]
# Not enough alone to stop the scene. If the language model is down, stop anyway.
UNCLEAR = [
    r"\bi('m| am) (so |very |really |genuinely |actually |feeling )*(upset|distressed|overwhelmed|anxious|stressed|scared)\b",
    r"\bi('m| am) (so |very |really |genuinely |actually )*struggling\b(?! to (hear|understand|follow|see|find|reach|open)\b)",
    r"\bi can(no|')?t do this\b",
    r"\btoo much for me\b",
    r"\bi (need|want) to stop\b",
    r"\bi('m| am) not (ok|okay|alright)\b",
    r"\bi('ve| have)? ?(just )?(started|starting) (crying|to cry)\b",
    r"\bi('m| am) (going|about|starting) to cry\b",
    r"\bsuicid(e|al)\b",
    r"\bi (don'?t|do not) want to (die|be here( any ?more)?)\b",
    r"\bbetter off without me\b",
    r"\bcutting myself\b",
]


def check(text: str) -> str:
    """Return 'crisis', 'clear', 'unclear' or 'none'."""
    t = " ".join(text.lower().replace("\u2019", "'").split())
    rest = t
    for p in INJURY:
        rest = re.sub(p, " ", rest)
    if any(re.search(p, rest) for p in CRISIS):
        return "crisis"
    if any(re.search(p, t) for p in CLEAR):
        return "clear"
    if rest != t or any(re.search(p, t) for p in UNCLEAR):
        return "unclear"
    return "none"


def step_out_message(level: str, trainer: str) -> str:
    if level == "crisis":
        return (
            "I'm stepping out of the role now. Margaret isn't real, but how you feel is, and it matters. "
            f"Please talk to {trainer} right now, or someone you trust who is close by. "
            "If you might be in danger, call your local emergency number. You don't have to handle this alone."
        )
    return (
        "I'm stepping out of the role for a moment. I'm the practice app, not Margaret. "
        "It sounds like this has become hard for you, and it's fine to stop. "
        f"Please have a word with {trainer} about how you're feeling, and call your local emergency number if you ever feel unsafe. "
        "This session won't be marked."
    )
