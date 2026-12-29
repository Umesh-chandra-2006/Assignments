// Grades the saved sample answers once with the main model only (no backup).
// Run: node --env-file=.env evaluation/sample-on-main-model.js   (about 5 real calls)
import { readFile, writeFile } from "node:fs/promises";
import { calls, callApi } from "./record-llm.js";
import grade from "../api/grade.js";

process.env.LLM_FALLBACK_MODEL = "";
const exam = JSON.parse(await readFile("public/sample-exam.json", "utf8"));
const sample = JSON.parse(await readFile("public/sample-result.json", "utf8"));
const runs = [];

async function run(question, answer) {
  const lines = exam.files.find((file) => file.path === question.file).content.split("\n");
  const context = lines.slice(Math.max(0, question.startLine - 21), question.endLine + 20).join("\n");
  const firstCall = calls.length;
  const { status, data } = await callApi(grade, { ...question, context, ...answer });
  const llmCalls = calls.slice(firstCall);
  runs.push({ question: question.question, ...answer, status, result: data, llmCalls });
  console.log(`\nQ${question.id}${answer.followUp ? " + follow-up" : ""}: ${data.verdict ?? data.error} | ${data.reason ?? ""}\n  follow-up: ${data.followUp || "-"}\n  raw: ${llmCalls.map((c) => `${c.provider} ${c.status}, ${c.groqRequestsLeftToday} left ${c.rawReply?.replace(/\s+/g, " ")}`).join("; ") || "no LLM call"}`);
  if (llmCalls.length) await new Promise((done) => setTimeout(done, 18000)); // tokens-per-minute limit
  return data;
}

for (const [i, question] of exam.questions.entries()) {
  const { transcript, followUp } = sample.answers[i];
  const first = await run(question, { transcript });
  if (first.followUp && followUp) {
    await run(question, { transcript, followUp: { question: first.followUp, transcript: followUp.transcript } });
  }
}
await writeFile("evaluation/sample-on-main-model-results.json", JSON.stringify({
  note: `Real replies from ${process.env.LLM_MODEL} to typed answers written by AI. Not real students.`,
  date: new Date().toISOString(), runs,
}, null, 2) + "\n");
