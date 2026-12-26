"""Margaret's trust score. The model labels what the student did; this code decides what it is worth.

Keeping the arithmetic here makes her reactions repeatable, testable and easy for a trainer to adjust.
"""
from dataclasses import dataclass, field

POSITIVE = {
    "greeted_warmly": 4,
    "listened": 5,
    "explained_reason": 5,
    "reassured_privacy": 6,
    "asked_permission": 7,
    "offered_choice": 8,
    "acknowledged_feelings": 8,
    "respected_refusal": 10,
}
NEGATIVE = {
    "patronising": -7,
    "rushed": -8,
    "dismissed_feelings": -10,
    "commanded": -12,
    "deceived": -12,
    "ignored_refusal": -14,
    "threatened": -20,
}
SIGNALS = {**POSITIVE, **NEGATIVE}

START_TRUST = 35
AGREE_AT = 60
MAX_GAIN, MAX_LOSS = 18, -30


def mood_for(trust: int) -> str:
    if trust < 20:
        return "upset"
    if trust < 45:
        return "guarded"
    if trust < 65:
        return "hesitant"
    return "open"


@dataclass
class Relationship:
    trust: int = START_TRUST
    wary_turns: int = 0  # after harsh treatment, trust comes back at half speed
    last_positive: set = field(default_factory=set)
    seen: list = field(default_factory=list)
    history: list = field(default_factory=lambda: [START_TRUST])

    @property
    def mood(self) -> str:
        return mood_for(self.trust)

    @property
    def may_agree(self) -> bool:
        """She can only say yes once she trusts the student AND has really been asked."""
        asked = {"asked_permission", "offered_choice"} & set(self.seen)
        return self.trust >= AGREE_AT and bool(asked) and self.wary_turns == 0

    def apply(self, signals: list[str]) -> int:
        signals = [s for s in dict.fromkeys(signals) if s in SIGNALS]
        good = {s for s in signals if s in POSITIVE}
        bad = {s for s in signals if s in NEGATIVE}
        # Repeating the same kind gesture every turn earns half: no magic phrase.
        gain = sum(POSITIVE[s] / (2 if s in self.last_positive else 1) for s in good)
        loss = sum(NEGATIVE[s] for s in bad)
        if self.wary_turns:
            gain /= 2
        change = round(max(MAX_LOSS, loss) + min(MAX_GAIN, gain))
        before = self.trust
        self.trust = max(0, min(100, self.trust + change))
        self.wary_turns = 2 if bad else max(0, self.wary_turns - 1)
        self.last_positive = good
        self.seen.extend(signals)
        self.history.append(self.trust)
        return self.trust - before
