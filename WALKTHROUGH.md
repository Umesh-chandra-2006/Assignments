# Walkthrough

## One answer, from speech to heatmap

1. **`app.js` `ask()`** shows the question, sets the state to Speaking and waits for `speak()`.
2. **`speech.js` `speak()`** finishes 300 ms after the voice stops. Only then does `ask()` call `listen()`,
   so the app cannot hear itself.
3. **`speech.js` `listen()`** gets text from Chrome in `onresult`. Every new word restarts a 4-second timer.
   When it runs out, `finish()` stops the recogniser, waits for its last words and returns the transcript.
4. **`app.js` `submitAnswer()`** stores the transcript and sets `needsGrading = true` *before* calling the server.
   That is why an API error cannot lose an answer.
5. **`server.js` `requestGrade()`** sends the snippet, 20 lines either side, the question, the points and the transcript.
6. **`api/grade.js`** checks the input. A bare "I don't know" is answered at once. Otherwise it calls `askLLM()`.
7. **`lib/llm.js`** calls the main model, checks the JSON, retries once if it is invalid, then tries the backup.
8. **`api/grade.js`** throws away points without a real quote and a claim. `checkAlternative()` does the same for a correct
   reason we did not expect, which also needs a real quote from the code. `decideVerdict()` picks the verdict.
9. **`app.js` `gradeCurrent()`** saves the grade, then `continueQuestion()` asks the follow-up if there is one, or moves to the next question. The same function resumes the exam after Back and Forward.
10. **`results.js` `renderFile()`** colours the question's lines using `describeAnswer()` from `report.js`.

## Each file

**Server**
- `api/questions.js`: turns a repo URL into questions. It loads files, asks the LLM, drops bad or overlapping questions, and retries once if fewer than 3 remain.
- `api/grade.js`: turns an answer into a verdict. The LLM supplies evidence for each point; plain code checks it and decides.
- `lib/github.js`: checks the URL, reads the file tree, filters it and downloads the 4 best-scoring files. It also turns GitHub's errors into clear messages.
- `lib/snippets.js`: finds a snippet in a file, ignoring spacing. It returns nothing if the snippet is missing or appears twice.
- `lib/llm.js`: the only file that knows about Gemini and Groq. It handles retries and the backup model.
- `lib/modes.js`: how each examiner asks and speaks. `strict` is the only setting that changes the verdict rule. `public/modes.js` has the names and text shown on the page.
- `lib/rate-limit.js`: counts recent requests per visitor in memory. Its comment explains why this is only a basic guard.
- `lib/errors.js`: `AppError` messages are safe to show. Any other error is logged and hidden behind a general message.
- `dev-server.js`: stands in for Vercel on your computer. It is not used in production.

**Browser**
- `public/index.html`, `public/style.css`: the four screens (setup, ready, exam, results) and how they look.
- `public/app.js`: runs the exam and holds its state. The `turn` number stops old speech or listening from acting after the student moves on.
- `public/speech.js`: `speak()` and `listen()`. All the workarounds for Chrome's speech behaviour are here.
- `public/server.js`: all requests to our own server. It cuts out the small piece of code the grader needs.
- `public/ui.js`: `element()` builds page elements using `textContent`, so repo code can never run as HTML. `renderCode()` shows the exam's code panel.
- `public/results.js`: the heatmap, details panel, "That's unfair" and the download button.
- `public/report.js`: labels, the score and the Markdown report. It never touches the page, so it is easy to test.
- `public/sample-exam.json`, `public/sample-result.json`: saved data for the two sample buttons.

## Five decisions you may be asked about

1. **Why does code decide the verdict, not the LLM?**
   The LLM gave the same answer different verdicts. Now it only answers small questions with quotes as evidence, and `decideVerdict()` is a few lines anyone can check.
2. **Why not trust the LLM's line numbers?**
   LLMs count badly. Searching for the text in the file either finds the right lines or drops the question.
3. **Why no database, and what does it cost?**
   It keeps the project small and private. The cost is that a refresh loses the exam, and a student can find the expected points in dev tools.
4. **Why the browser's speech recognition?**
   It is free and needs no audio upload code. The cost is that it needs Chrome and mishears code terms, so the grader gets the file's identifiers.
5. **What happens when the AI is down?**
   The backup model is tried. If that fails, the answer is kept, shown as "Not graded yet", left out of the score, and can be retried.

## Three small changes to practise

1. **Change the silence limit.** In `public/speech.js`, set `SILENCE_MS` to `6000`. The number on the page updates by itself. Warm-up has its own `silenceMs` in `public/modes.js`. Check by pausing mid-answer.
2. **Make grading stricter.** In `decideVerdict()` in `api/grade.js`, make every mode as strict as High-level defence: set `enoughCovered` to `coveredCount === totalCount`.
   Run `npm test`. Two tests should fail, because they expect 2 of 3 points to be enough. Explain why, then update them.
3. **Show the difficulty.** In `showQuestion()` in `public/app.js`, add `question.difficulty` to the `progress` text:
   `` `Question ${index + 1} of ${exam.questions.length} (${question.difficulty})` ``
