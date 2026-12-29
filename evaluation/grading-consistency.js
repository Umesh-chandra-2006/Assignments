// Grades a good, a vague and a wrong answer 5 times each with the real model.
// Run: node --env-file=.env evaluation/grading-consistency.js [answer name] [results file]
// All three answers take about 5 minutes. One answer takes about 90 seconds.
import { readFile, writeFile } from "node:fs/promises";
import { calls, callApi } from "./record-llm.js";
import grade from "../api/grade.js";

const SECONDS_BETWEEN_CALLS = 18; // stays under Groq's tokens-per-minute limit
const exam = JSON.parse(await readFile("public/sample-exam.json", "utf8"));
const [immediate, compile] = exam.questions;

const ANSWERS = [
  { name: "good", question: immediate, transcript: "if it is true it logs straight away when the request comes in, before the response is done. if false it waits for the response to finish so it can log the status and the time taken" },
  { name: "vague", question: compile, transcript: "um I think it would mess up the format somehow" },
  { name: "wrong", question: immediate, transcript: "immediate makes the server send the response faster by skipping the queue" },
];

function contextFor(question) {
  const lines = exam.files.find((file) => file.path === question.file).content.split("\n");
  return lines.slice(Math.max(0, question.startLine - 21), question.endLine + 20).join("\n");
}

const only = process.argv[2] || "";
const resultsFile = process.argv[3] || "evaluation/grading-consistency-results.json";
const chosen = ANSWERS.filter((answer) => !only || answer.name === only);

const runs = [];
for (let run = 1; run <= 5; run++) {
  for (const { name, question, transcript } of chosen) {
    if (runs.length > 0) await new Promise((done) => setTimeout(done, SECONDS_BETWEEN_CALLS * 1000));
    const firstCall = calls.length;
    const { status, data } = await callApi(grade, { ...question, context: contextFor(question), transcript });
    runs.push({ answer: name, run, status, result: data, llmCalls: calls.slice(firstCall) });
    console.log(name, run, status, data.verdict, data.pointsCovered?.length, `majorError=${data.majorError}`, calls.at(-1)?.provider, calls.at(-1)?.groqRequestsLeftToday);
  }
}
await writeFile(resultsFile, JSON.stringify({
  note: "Real model replies to typed answers written by AI. Not real students.",
  date: new Date().toISOString(),
  answers: chosen.map(({ name, question, transcript }) => ({ name, question: question.question, expectedPoints: question.expectedPoints, transcript })),
  runs,
}, null, 2) + "\n");
