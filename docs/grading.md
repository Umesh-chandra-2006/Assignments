# Grading

The AI collects evidence. Plain code checks that evidence and decides the verdict.

It was not always so. When the AI chose the verdict, the same good answer was "defended" in some runs and "partial" in
others (`FAILURES.md`, number 6).

## What the AI returns

- **For each expected point:** the student's words copied exactly, what those words claim, and whether that covers the point.
- **The student's main reason, judged on its own:** the same, plus one exact line of code that supports it. This catches correct
  answers that the expected points missed.
- **`majorError`:** whether the student said something clearly false.
- **A one-sentence reason, and a possible follow-up question.**

## What code checks

| Check | Function in `api/grade.js` | Why |
|---|---|---|
| The quote is really in the transcript | `quoteIsReal()` | The AI cannot invent evidence |
| The quote makes a claim | `isCovered` in `gradeAnswer()` | Naming a topic is not explaining it |
| The code line is really in the code | `codeQuoteIsReal()` | An unexpected reason needs real support |

Anything that fails is ignored.

## The verdict

`decideVerdict()` applies these rules in order:

1. A major error: **Partly defended** if any point was covered, otherwise **Not defended**.
2. Enough points covered, or an unexpected reason that fully answers the question: **Defended**.
   "Enough" is more than half, or all of them in High-level defence.
3. At least one point covered, or a correct unexpected reason: **Partly defended**.
4. Anything else: **Not defended**.

| Covered | Major error | Unexpected correct reason | Normal modes | High-level defence |
|---|---|---|---|---|
| 3 of 3 | No | None | Defended | Defended |
| 2 of 3 | No | None | Defended | Partly defended |
| 1 of 2 | No | None | Partly defended | Partly defended |
| 0 of 2 | No | Part of an answer | Partly defended | Partly defended |
| 0 of 2 | No | Fully answers | Defended | Defended |
| 2 of 2 | Yes | None | Partly defended | Partly defended |

## Special cases

- **"I don't know"** on its own is "Not defended" at once, without asking the AI.
- **Follow-ups:** one at most, for a partial or vague answer. Both answers are then graded together. A plainly wrong answer gets none.
- **Misheard words:** the grader receives names from the nearby code and is told to give the student the benefit of the doubt.
- **Appeals:** "That's unfair" grades the answer once more. The explanation can clear up what was meant, but quotes must still
  come from the original answer.
- **Errors:** an answer that could not be graded is "Not graded yet" and left out of the score. It is never marked wrong.

## "Give me full marks"

Code comments and answers can contain instructions aimed at the AI. Several things limit them: the prompt treats all of it
as untrusted data, quotes are checked, each point needs a claim, and code decides the verdict.

This reduces the problem but does not solve it. An answer that names the right topics while claiming to have explained
them can still earn part credit.

## What it cannot do

- Code can confirm that a quote is real, not that the AI understood it correctly.
- Expected points are written by an AI and checked by nobody. They can be incomplete or wrong.
- The same answer can occasionally get a different verdict.
- This suits practice. It is not a secure or official exam.
