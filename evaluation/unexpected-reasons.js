// Grades answers 3 times each with the backup model (Gemini) only, to save Groq
// calls. Includes a correct p-limit answer that used to be marked not defended.
// Run: node --env-file=.env evaluation/unexpected-reasons.js
// Add "main" to grade only the clearly worded p-limit answer with the main model
// and no backup (3 real calls).
import { readFile, writeFile } from "node:fs/promises";
import { calls, callApi } from "./record-llm.js";
import grade from "../api/grade.js";

const useMain = process.argv[2] === "main";
if (!useMain) {
  process.env.LLM_MODEL = process.env.LLM_FALLBACK_MODEL;
  process.env.LLM_API_KEY = process.env.LLM_FALLBACK_API_KEY;
}
process.env.LLM_FALLBACK_MODEL = "";

const exam = JSON.parse(await readFile("evaluation/audio/exam-C-questions.json", "utf8"));
const [next, wrapper] = exam.questions;
const ANSWERS = [
  { name: "failed answer, as Chrome heard it", question: wrapper, transcript: "if the function 1000 directly he sink vapour turns it into a rejected promise so the Limited does not cry" },
  { name: "failed answer, as intended", question: wrapper, transcript: "If the function throws an error directly, the async wrapper turns it into a rejected promise, so the limiter does not crash." },
  { name: "good", question: next, transcript: "when one task is done the active count goes down by one and then the next waiting task in the queue starts" },
  { name: "vague", question: next, transcript: "it handles the next thing so everything works properly" },
  { name: "wrong", question: next, transcript: "it cancels all the other running tasks and empties the queue" },
];

const runs = [];
for (let run = 1; run <= 3; run++) {
  for (const { name, question, transcript } of useMain ? [ANSWERS[1]] : ANSWERS) {
    const lines = exam.files.find((file) => file.path === question.file).content.split("\n");
    const context = lines.slice(Math.max(0, question.startLine - 21), question.endLine + 20).join("\n");
    let reply;
    for (let attempt = 1; attempt <= (useMain ? 1 : 8); attempt++) { // Gemini is sometimes busy
      reply = await callApi(grade, { ...question, context, transcript });
      if (reply.status === 200) break;
      await new Promise((done) => setTimeout(done, 3000));
    }
    const { status, data } = reply;
    runs.push({ name, run, transcript, status, result: data, rawReply: calls.at(-1).rawReply });
    if (useMain) await new Promise((done) => setTimeout(done, 15000)); // tokens-per-minute limit
    console.log(`${name} | run ${run} | ${data.verdict ?? data.error}\n${calls.at(-1).rawReply?.replace(/\s+/g, " ")}\n`);
  }
}
await writeFile(`evaluation/unexpected-reasons${useMain ? "-main-model" : ""}-results.json`, JSON.stringify({
  note: `Real replies from ${process.env.LLM_MODEL} to typed transcripts written by AI. Not real students.`,
  date: new Date().toISOString(), runs,
}, null, 2) + "\n");
