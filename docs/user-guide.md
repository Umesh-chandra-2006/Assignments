# User guide

## Before you start

- Use Google Chrome on a desktop or laptop, with a microphone.
- The repo must be public on GitHub.
- Chrome may send your voice to Google to turn it into text. Your answers and small pieces of the repo's code go to
  the AI provider (Groq, or Google Gemini as a backup) for grading. The app itself stores nothing.

## Take an exam

1. **Pick your examiner.** See [Exam modes](modes.md) for the differences.
2. **Paste the repo URL**, such as `https://github.com/owner/repo`, and press **Question me**.
   To try the app without a repo, press **Try a sample repo** (Viva and Roaster only).
3. Press **Start exam** and allow the microphone.
4. Listen to the question. When you see **Listening**, answer in your own words.
5. Stop talking for 4 seconds (8 in Warm-up) and your answer is sent. The bar under the moving lines shows the time
   left. **Done answering** sends it at once.
6. If your answer is incomplete, you may get one follow-up question.

| Button | What it does |
|---|---|
| Done answering | Sends your answer now |
| Repeat | Reads the question again and starts your answer over |
| Skip | Leaves the question unanswered. You cannot come back to it |
| Show the code | Built with AI only: shows the lines behind the question |
| Back, Home | Leaves the exam and turns the microphone off. Your answers are kept |

After **Back**, press **Continue exam** to return to the same question. Reloading the page loses the exam.

## Read your results

- The score counts only the questions you were asked, not the whole repo.
- Each question's lines are coloured: green for defended, amber for partly defended, red for not defended, grey for
  skipped or not graded. Everything else is marked "not examined".
- Use the numbers, **Previous** and **Next question** to move between questions.
- **That's unfair** lets you explain why a grade is wrong, for example because a word was misheard. The answer is
  graded again once. It cannot add knowledge that was not in your answer.
- **Download report** saves everything as a Markdown file.

## When something goes wrong

| Problem | What to do |
|---|---|
| The microphone does not work | Click the icon beside the address bar, allow the microphone and reload. You can always type instead |
| "I did not hear anything" | Press Repeat, or type your answer |
| Code words are misheard | This is common. The grader expects it, so carry on. Use **That's unfair** if it cost you marks |
| "Grading failed" | Your answer is saved. Press **Retry grading**, or **Grade later** to do it from the results page |
| "The AI model is not responding properly" | Wait a minute and try again. The free AI limits are shared by everyone using the site |
| "Repo not found" | Check the spelling, and that the repo is public |
| "No suitable source files found" | The repo has no supported source files under 40 KB |
| Fewer than 5 questions | Normal. Questions that fail the checks are dropped |
