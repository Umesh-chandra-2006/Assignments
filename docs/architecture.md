# Architecture

Plain HTML, CSS and JavaScript in the browser, and two serverless functions. There are no npm packages, no build step
and no database.

```mermaid
flowchart TD
  subgraph Browser
    app["app.js: pages and exam state"]
    speech["speech.js: speak and listen"]
    results["results.js, report.js: heatmap and report"]
  end
  subgraph Server["Vercel functions"]
    questions["api/questions.js"]
    grade["api/grade.js"]
    llm["lib/llm.js"]
  end
  app <--> speech
  app --> results
  app -->|repo URL, mode| questions
  app -->|snippet, answer, mode| grade
  results -->|appeal or retry| grade
  questions -->|lib/github.js| github["GitHub"]
  questions --> llm
  grade --> llm
  llm --> groq["Groq (main)"]
  llm -->|if the main model fails| gemini["Gemini (backup)"]
```

## From a repo to questions

1. `lib/github.js` checks the URL and reads the list of files.
2. It drops folders such as `node_modules` and `tests`, files over 40 KB and minified code, then scores the rest.
   Larger files, entry points such as `index.js`, and folders such as `src` score higher. The best 4 are used.
3. `api/questions.js` sends about 20,000 characters of code to the AI (13,000 in Built with AI, which also gets the README and file names).
4. Code checks every question. It is dropped if the quoted lines are not in the file exactly once, if it overlaps
   another question, if it has 30 words or more, or if it breaks a rule of the mode.
5. If fewer than 3 are left, the AI is asked once more. At most 5 are kept.

The AI never supplies line numbers. `lib/snippets.js` finds them by searching for the quoted text.

## From speech to a verdict

1. `speak()` reads the question. Listening starts 300 ms after it ends, so the app does not hear itself.
2. `listen()` collects Chrome's text. Each new word restarts the silence timer.
3. The answer is stored and marked "needs grading" **before** the server is called, so an error cannot lose it.
4. The server receives only the snippet and 20 lines either side, never the whole file.
5. The AI returns evidence and code decides the verdict. See [Grading](grading.md).

## State in the browser

`public/app.js` holds everything in a few variables:

| Variable | Meaning |
|---|---|
| `exam` | The repo name, mode, files and questions |
| `answers` | One per question: the transcript, follow-up, result and whether it still needs grading. `null` until the exam starts |
| `current` | The index of the question on screen |
| `finished` | Whether the results can be shown |
| `turn` | Goes up whenever the student moves on. Older speech, listening and grading compare their number to it and stop if it has changed |

## Pages

`PAGES` in `app.js` lists four pages: setup, ready, exam and results. Each has an address (`#ready`, `#exam`,
`#results`), so the browser's Back and Forward work. `canOpen` says whether a page makes sense now. If not, for example
after a reload, the start page opens instead. `showPage()` always calls `pauseExam()` first, which stops the voice and
the microphone.

## Main decisions

| Decision | Why | What it costs |
|---|---|---|
| No database | Simple and private | Reloading loses the exam. A student can find the expected points in dev tools |
| Chrome's own speech recognition | Free, and no audio handling to write | Needs Chrome, and mishears code terms |
| Code decides verdicts, not the AI | The AI gave the same answer different verdicts | The rule is simple and can miss nuance |
| Two AI providers | Either can be busy or out of quota | The backup is a smaller model and can write weaker questions |
| No framework or packages | Every line can be explained and changed | Page updates are written by hand |
| Repo text shown with `textContent` | Code from a stranger's repo can never run as HTML | None |

[WALKTHROUGH](../WALKTHROUGH.md) lists what every file does.
