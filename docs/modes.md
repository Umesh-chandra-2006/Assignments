# Exam modes

| Mode | Id | Asks about | To be "Defended" |
|---|---|---|---|
| Viva | `viva` | Why code is there, and what breaks without it | More than half the expected points |
| Warm-up | `warmup` | Easy ideas, one at a time. Allows 8 seconds of silence | More than half |
| Roaster | `roaster` | As Viva, while teasing the code | More than half |
| High-level defence | `highlevel` | Design, scale and failure | Every expected point |
| Built with AI | `aibuilt` | Decisions and trade-offs, never code | More than half |

In every mode, one correct reason we did not expect also counts as "Defended" if it fully answers the question.

Two rules apply to all of them:

- **Tone never changes the verdict.** Roaster may tease the code or the answer, but is told never to joke about the
  student, their English or their accent.
- **The mode is always shown** on the results page and in the report, so a Warm-up score cannot pass for a High-level one.

## Built with AI

This mode is for people who directed AI tools and may not have read the code closely.

- It has its own prompt. The AI must write down a decision the project made before it writes a question about it.
- It is given the README and the list of files as well as code, and may ask about the README.
- It writes 7 questions, and code keeps up to 5 that pass the checks in `lib/modes.js`:
  - `isAboutCode()` drops questions with a joined name from the file, such as `activeCount`, or a programmer's word, such as "callback".
  - `namesLibrary()` drops questions that name a library imported by the JavaScript or Python files, including big ones such as React.
- The code is hidden during the exam unless the student asks for it.
- The grader accepts any sound reason that fits the project. "The AI chose it" is not a reason.

**Known gaps:** other technical wording still gets through. One live question asked about a "linear-time filter".
Follow-up questions are checked for code words but not for library names. Repos that are developer libraries get more
technical questions, because their users are developers.

## Where a mode is defined

| File | Holds |
|---|---|
| `lib/modes.js` | Instructions for the AI, and the settings below |
| `public/modes.js` | The name, tagline and example question on the start page |
| `public/style.css` | The page and text colours |

| Setting in `lib/modes.js` | Effect |
|---|---|
| `questions` | Added to the normal question prompt |
| `system` | Replaces the normal question prompt completely |
| `tone` | How the grader words its reason and follow-up |
| `grading` | Extra grading instructions |
| `strict` | Requires every expected point |
| `decisionsOnly` | Sends the README and turns on the checks for code words and libraries |

| Setting in `public/modes.js` | Effect |
|---|---|
| `silenceMs` | How long the student may pause, if not 4 seconds |
| `hideCode` | Hides the code until the student asks for it |

## Add a mode

1. Add an entry with the same id to both `lib/modes.js` (at least `questions` and `tone`) and `public/modes.js`
   (`name`, `tagline` and `example`).
2. Add its colours to `public/style.css`:
   `body[data-mode="yourid"] { --page: #...; }`. Set `--ink` too if the background is dark.
3. Run `npm test`. A test fails if the two files do not list the same modes.

The start page builds its buttons from `public/modes.js`, so the HTML does not change.
