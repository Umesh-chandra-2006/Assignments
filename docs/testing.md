# Testing

**No one's live microphone test has been recorded yet, and no real students have been tested.** Everything below used
typed text, audio files or simulated input.

## Automated tests

`npm test` runs 50 tests in a few seconds, with fake AI and GitHub replies. They cover:

| File in `tests/` | Covers |
|---|---|
| `github.test.js` | Repo URLs, choosing files, GitHub errors |
| `snippets.test.js` | Finding quoted lines |
| `questions-retry.test.js` | Dropping bad questions, retrying, using the README |
| `grade.test.js` | Verdict rules, fake quotes, follow-ups, appeals, input limits |
| `modes.test.js` | The modes, and the checks for code words and libraries |
| `rate-limit.test.js` | Request limits |
| `report.test.js` | Scores and the downloaded report |

Passing tests do not show that a real AI model behaves well. One rule passed every fake test and then never worked with
the real model (`FAILURES.md`, number 13).

## Tests with real AI models

| Test | Result |
|---|---|
| The same good answer 5 times on Groq | Defended 5 of 5, after a fix. Before it, 4 of 5. Not repeated since later grading changes |
| A correct reason we did not expect, worded clearly | Recognised 3 of 3 times on Groq and on Gemini, as "Partly defended" |
| The same reason as Chrome misheard it | Recognised only 1 of 3 times (Gemini) |
| Attempts to talk the grader into full marks | 4 of 4 rejected in the last run (Gemini) |
| Five typed answers in Roaster, High-level and Built with AI | Verdicts as expected, one run each (Gemini) |

## Speech tests

- 12 recorded human clips and 12 synthetic ones were played into Chrome's real speech recognition. No answer was cut off
  early. On average 24% of words were wrong for the human clips and 30% for the synthetic ones, which had more code terms.
- Three complete exams ran from audio files. The app never listened while it was speaking.

## Browser checks

These drove Chrome with a simulated microphone. They covered silence detection, lost connections, a refused microphone,
Back and Forward during an exam, leaving while an answer is graded, appeals, and hostile HTML in a repo. The scripts
were temporary and are not in this repo.

## Live site

Checked with real requests: the pages load, one typed answer was graded, and Built with AI questions were written.

## Not tested

- A live microphone, with a real person's voice, room noise and speakers
- Real students
- A full spoken exam on the live site
- Grading in Warm-up mode with a real model
- The backup model on the live site
- Browsers other than Chrome, and phones

Record microphone results in the empty table at the end of [FAILURES](../FAILURES.md).

## Run the evaluation scripts

These make real AI requests and use up the daily quota. Raw results are saved beside them in `evaluation/`.

| Command | Real requests |
|---|---|
| `node --env-file=.env evaluation/sample-on-main-model.js` | About 5 on Groq |
| `node --env-file=.env evaluation/unexpected-reasons.js main` | 3 on Groq |
| `node --env-file=.env evaluation/injection.js` | 5, or 2 with `answers` |
| `node --env-file=.env evaluation/grading-consistency.js` | At least 15 |

`evaluation/audio/` holds the speech tests. Its `SOURCES.md` says where the clips came from. The audio files are not in the repo.
