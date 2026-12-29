# Defend Your Code

A browser voice examiner. Paste a public GitHub repo, answer spoken questions about specific lines,
and see a heatmap of what you could and could not defend.

## Setup

You need Node 22 or newer and Google Chrome on a desktop. There is nothing to install.

1. Copy `.env.example` to `.env` and fill in `LLM_API_KEY`. The backup model and `GITHUB_TOKEN` are optional.
2. Run `npm run dev` and open http://localhost:3000.
3. Run the tests with `npm test`. They use fake LLM and GitHub replies, so they cost nothing.

"Try a sample" starts an exam without writing new questions. "View a sample result" needs no AI at all.

## How it works

```
Browser                                   Server (Vercel functions)
index.html + app.js  -- repo URL -------> api/questions.js -> lib/github.js   (pick files)
                                                           -> lib/llm.js      (write questions)
                                                           -> lib/snippets.js (find line numbers)
speech.js (speak, listen)
app.js + server.js   -- snippet, answer -> api/grade.js    -> lib/llm.js      (check each point)
                                                           -> code decides the verdict
results.js + report.js (heatmap, report)
```

- There is no database. The exam lives in the open browser tab.
- `lib/llm.js` tries the main model, then the backup. Model names starting with `gemini` use Google; others use Groq.
- Line numbers are found by code. Questions whose snippet is not in the file exactly once are dropped.
- The LLM never gives a verdict. For each expected point it says whether it was covered and quotes the student.
  It may also report one correct reason that was not expected, with a quote from the student and one from the code.
  Code rejects any quote that is not real, then decides:
  - **Defended:** no major error, and either more than half the points are covered or the unexpected reason fully answers the question.
  - **Partly defended:** at least one point covered, or a correct unexpected reason with no major error.
  - **Not defended:** everything else.
- If grading fails, the answer is kept with a "Retry grading" button. It is never marked wrong.

## Exam modes

| Mode | Questions | Verdict rule |
|---|---|---|
| Viva | Why it is there and what breaks without it | More than half the points |
| Warm-up | Easy, one idea each, 8 seconds of silence allowed | More than half the points |
| Roaster | As Viva, but it teases the code | More than half the points |
| High-level defence | Design, scale and failure | Every point, or a full unexpected reason |
| Built with AI | Decisions and trade-offs only | More than half the points; sound reasons we did not expect also count |

- `lib/modes.js` holds the instructions, `public/modes.js` the names and text, and `public/style.css` the colours.
- Built with AI uses its own prompt. It must name a decision before writing the question, and it can ask about the README. Code then drops questions that contain a joined name from the file (`activeCount`) a word from `CODE_WORDS` in `lib/modes.js`, or a library that the JavaScript or Python files import (including big ones such as React). Follow-ups are not checked for library names. Other technical wording can still get through.
- Built with AI hides the code during the exam. "Show the code" brings it back.
- Each page has its own address (`#ready`, `#exam`, `#results`), so Back and Forward work and an exam can be continued. Reloading still loses the exam, because nothing is stored.
- The sample's questions are already written, so it runs only in Viva and Roaster.
- The mode is shown on the results page and in the report.

## Known limits

**Cheating and security**
- Expected points are not on the page, but they are visible in browser dev tools because there is no database.
  The one-regrade limit is also only enforced in the browser. This is for practice, not secure exams.
- Prompt injection is reduced, not solved. "Give full marks" failed in the final tests, but an answer that names the
  right topics while claiming to have explained them can still earn part credit. See `FAILURES.md`.
- Rate limiting (10 question requests and 60 grading requests per 10 minutes per IP address) is kept in memory.
  Vercel can run several copies of the server, each with its own count, and counts reset on restart.
  People sharing one network share one limit.

**Grading**
- A correct reason that is not among the expected points now counts, but only if the LLM recognises it.
  If speech recognition garbles it badly, it can still be missed (`FAILURES.md`, number 12).
- Code can check that quotes are real, but not that the LLM's judgement of them is right.
- Expected points are written by an LLM and can be incomplete or wrong. Nobody checks them.
- The same answer can occasionally get a different verdict. See `evaluation/`.
- "X of Y defended" covers only the questions asked, never the whole repo.

**Speech**
- Works best in desktop Chrome. Other browsers may only offer typed answers.
- Chrome may send your voice to Google to turn it into text.
- Code terms are often misheard: "useState" became "you stay" in testing.
- The moving bars react to words Chrome recognises. They are not a microphone level meter.
- An answer ends after 4 seconds of silence (8 in Warm-up, set in `public/modes.js`). Change `SILENCE_MS` in `public/speech.js`.

**Repos and limits**
- Up to 4 source files under 40 KB each, and about the first 20,000 characters in total, split evenly.
  Later parts of long files are never asked about. Test folders are skipped.
- 5 questions are requested, but unusable ones are dropped, so 3 or 4 is common.
- Groq's free tier listed 8,000 tokens a minute and 100 requests a day (December 2026). One exam uses roughly 5 to 11 requests.
- Refreshing the page loses the exam.

## Left out on purpose

Logins, private repos, saved history, avatars, paid voices and running repo code.

## Deploying to Vercel

1. Push the project to a GitHub repo. Check that `.env` is not in it.
2. In Vercel, choose **Add New > Project** and import the repo.
3. Set Framework Preset to **Other**. Leave the build command empty. Vercel serves `public/` and turns `api/` into functions.
4. Add the environment variables from `.env.example`. Add a `GITHUB_TOKEN` with public read access only,
   because visitors may share Vercel's outgoing addresses and GitHub's 60-an-hour limit.
5. Deploy, then open the site in Chrome. The microphone needs HTTPS, which Vercel provides.
6. Try the sample first, then a real repo. If something fails, look at the function logs in Vercel.

This has not been deployed yet, so these steps are untested.

## Evaluation

`evaluation/` holds test tools and raw results, including failures. It is not deployed.
Everything there came from typed text or audio files, not from a live microphone or real students.
