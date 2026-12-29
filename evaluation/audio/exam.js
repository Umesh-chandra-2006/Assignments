// Runs whole exams in the real app from audio files: Chrome speaks the question
// (muted), its real speech recognition hears the clip, and the real model grades.
// Run: node --env-file=.env evaluation/audio/exam.js A [backup]   (A, B or C)
// "backup" grades with the backup model only, to save the main model's daily limit.
import { readFile, writeFile } from "node:fs/promises";
import { openPage, startApp, sleep } from "./chrome.js";

// For each question: the clip for the answer, then the clip for any follow-up.
const EXAMS = {
  A: [["q1-good-pause", "q3-dont-know"], ["q2-vague", "q2-followup-good"], ["q3-dont-know", "q3-dont-know"], ["q4-wrong", "q3-dont-know"]],
  B: [["q1-good-noise", "q3-dont-know"], ["q2-followup-good", "q3-dont-know"], ["q3-good-terms", "q3-dont-know"], ["q4-good", "q3-dont-know"]],
  // A different repo. Its questions came from the real /api/questions and were saved.
  C: [["c1-good", "q3-dont-know"], ["c2-other-reason", "q3-dont-know"], ["c3-partial", "c3-followup"]],
};
const name = process.argv[2];
const plan = EXAMS[name];
const DIR = "evaluation/audio";

const useBackup = process.argv[3] === "backup";
const { LLM_FALLBACK_MODEL, LLM_FALLBACK_API_KEY, LLM_MODEL } = process.env;
const app = startApp(useBackup ? { LLM_MODEL: LLM_FALLBACK_MODEL, LLM_API_KEY: LLM_FALLBACK_API_KEY, LLM_FALLBACK_MODEL: "" } : {});
const savedQuestions = name === "C" ? await readFile(`${DIR}/exam-C-questions.json`, "utf8") : null;
await sleep(1000);
const page = await openPage("http://localhost:3000", 9420);
const stop = setTimeout(() => { console.log("Took too long, stopping"); page.close(); app.kill(); process.exit(1); }, 280000);

const names = [...new Set(plan.flat())];
await page.loadClips(names.map((n) => ({ name: n, file: `${DIR}/wav/tts/${n}.wav` })));
await page.run(`(() => {
  const plan = ${JSON.stringify(plan)};
  const library = Object.fromEntries(clips.map((clip) => [clip.name, clip]));
  window.pickClip = () => {
    const question = Number(document.querySelector("#progress").textContent.match(/\\d+/)[0]);
    const isFollowUp = document.querySelector("#question-text").textContent.startsWith("Follow-up");
    return library[plan[question - 1][isFollowUp ? 1 : 0]];
  };
  window.grades = [];
  const realFetch = window.fetch.bind(window);
  const saved = ${savedQuestions};
  window.fetch = async (url, options) => {
    if (saved && url === "sample-exam.json") return Response.json(saved);
    const response = await realFetch(url, options);
    if (url === "/api/grade") {
      const sent = JSON.parse(options.body);
      audioLog.push({ ms: Math.round(performance.now()), event: "graded" });
      grades.push({ question: sent.question, transcript: sent.transcript, followUp: sent.followUp, status: response.status, result: await response.clone().json() });
    }
    return response;
  };
  document.querySelector("#sample-exam-button").click();
})()`);
await sleep(1000);
await page.run(`document.querySelector("#start-button").click()`);

let lastState = "";
while (!(await page.run(`!document.querySelector("#results-screen").hidden`))) {
  const state = await page.run(`["progress", "state", "message"].map((id) => document.getElementById(id).textContent).join(" | ")`);
  if (state !== lastState) console.log((lastState = state));
  if (state.includes("Grading failed")) { await sleep(15000); await page.run(`document.querySelector("#retry-button").click()`); }
  if (state.includes("Waiting for you")) await page.run(`document.querySelector("#skip-button").click()`);
  await sleep(200);
}

const { grades, audioLog, verdicts, voices } = await page.run(`({ grades, audioLog,
  verdicts: [...document.querySelectorAll(".verdict")].map((node) => node.textContent),
  voices: speechSynthesis.getVoices().map((voice) => voice.name + " " + voice.lang) })`);
await writeFile(`${DIR}/exam-${name}-results.json`, JSON.stringify({
  note: "Full exam from synthetic speech files through installed Chrome's real speech recognition, graded by the real model. Not a live microphone, not a real student.",
  date: new Date().toISOString(), mainModel: useBackup ? LLM_FALLBACK_MODEL : LLM_MODEL, plan, verdicts, grades, audioLog,
}, null, 2) + "\n");

for (const g of grades) console.log(`\nQ: ${g.question}\n  heard: ${g.transcript}${g.followUp ? `\n  follow-up: ${g.followUp.question}\n  heard: ${g.followUp.transcript}` : ""}\n  ${g.status} ${g.result.verdict} ${g.result.reason ?? g.result.error}`);
console.log("\nVerdicts:", verdicts.join(", "));
console.log("Listened while speaking:", audioLog.some((entry) => entry.detail === "WHILE SPEAKING"));
console.log("Voices:", voices.length, voices.filter((v) => v.endsWith("en-IN")).join(", ") || "no en-IN voice");
clearTimeout(stop);
page.close();
app.kill();
process.exit(0);
