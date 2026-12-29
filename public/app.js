import { requestQuestions, requestGrade, loadSavedFile } from "./server.js";
import { canListen, microphoneAllowed, speak, stopSpeaking, listen, SILENCE_MS } from "./speech.js";
import { element, renderCode } from "./ui.js";
import { MODES, SAMPLE_MODES } from "./modes.js";
import { renderResults } from "./results.js";

const find = (id) => document.getElementById(id);

// ---- Exam state, kept only in this page ----
let exam; // { repo, files, questions }
let answers; // one per question: { transcript, followUp, result, needsGrading }
let current; // index of the current question
let useVoice; // false when the microphone cannot be used
let listener = null; // the active listen() call

// Goes up whenever the exam moves on. Async work compares its own number to
// this one, and stops if the student has moved on in the meantime.
let turn = 0;

function showScreen(name) {
  document.body.dataset.screen = name; // the CSS uses this for the cover page
  for (const screen of ["setup", "ready", "exam", "results"]) {
    find(`${screen}-screen`).hidden = screen !== name;
  }
}

// ---- Examiner picker ----
const chosenMode = () => document.querySelector("[name=mode]:checked").value;
const silenceMs = () => MODES[exam.mode].silenceMs || SILENCE_MS;

// The page takes the examiner's colours, and shows a question they might ask.
function showMode() {
  const mode = MODES[chosenMode()];
  document.body.dataset.mode = chosenMode();
  find("hero-question").textContent = mode.example;
  find("hero-tagline").textContent = mode.tagline;
  updateSampleButton();
}

function updateSampleButton() {
  const hasSample = SAMPLE_MODES.includes(chosenMode());
  find("sample-exam-button").disabled = !hasSample;
  find("sample-exam-button").textContent = hasSample ? "Try a sample repo" : "Sample repo: Viva and Roaster only";
}

for (const [id, mode] of Object.entries(MODES)) {
  const label = element("label");
  const input = element("input");
  Object.assign(input, { type: "radio", name: "mode", value: id, checked: id === "viva" });
  input.addEventListener("change", showMode);
  label.append(input, element("span", mode.name));
  find("modes").append(label);
}
showMode();

// ---- Setup ----
function showReady(loadedExam) {
  exam = loadedExam;
  find("ready-mode").textContent = MODES[exam.mode].name;
  find("ready-silence").textContent = silenceMs() / 1000;
  find("ready-title").textContent = `${exam.questions.length} questions about ${exam.repo}`;
  showScreen("ready");
}

async function runSetup(message, action) {
  const buttons = find("setup-screen").querySelectorAll("button, [name=mode]");
  const status = find("setup-status");
  buttons.forEach((button) => { button.disabled = true; });
  status.classList.remove("error");
  status.textContent = message;
  try {
    await action();
    status.textContent = "";
  } catch (error) {
    status.classList.add("error");
    status.textContent = `${error.message} You can still try the sample.`;
  } finally {
    buttons.forEach((button) => { button.disabled = false; });
    updateSampleButton(); // it may need to stay off
  }
}

find("repo-form").addEventListener("submit", (event) => {
  event.preventDefault();
  runSetup("Reading the repo and writing questions. This can take up to a minute.", async () => {
    showReady(await requestQuestions(find("repo-url").value, chosenMode()));
  });
});

find("sample-exam-button").addEventListener("click", () => {
  runSetup("Loading the sample.", async () => {
    const sample = await loadSavedFile("sample-exam.json");
    showReady({ ...sample, mode: chosenMode() });
  });
});

find("sample-result-button").addEventListener("click", () => {
  runSetup("Loading the sample.", async () => {
    const [sampleExam, sampleResult] = await Promise.all([
      loadSavedFile("sample-exam.json"),
      loadSavedFile("sample-result.json"),
    ]);
    exam = sampleExam;
    document.body.dataset.mode = exam.mode;
    answers = sampleResult.answers;
    showResults(sampleResult.note);
  });
});

find("start-button").addEventListener("click", async () => {
  find("start-button").disabled = true;
  useVoice = canListen && (await microphoneAllowed());
  find("start-button").disabled = false;
  answers = exam.questions.map(() => ({ transcript: "", needsGrading: false }));
  showScreen("exam");
  showQuestion(0);
});

// ---- Exam ----
// Show the state, and enable only the buttons that make sense in it.
function setState(state, message = "") {
  find("state").textContent = state;
  find("state").dataset.state = state;
  find("message").textContent = message;

  const failed = state === "Grading failed";
  find("done-button").hidden = failed || !useVoice;
  find("done-button").disabled = state !== "Listening";
  find("retry-button").hidden = !failed;
  find("repeat-button").disabled = failed || state === "Thinking";
  find("skip-button").disabled = state === "Thinking";
  find("skip-button").textContent = failed ? "Grade later" : "Skip";
}

function showQuestion(index) {
  current = index;
  const question = exam.questions[index];
  find("progress").textContent = `Question ${index + 1} of ${exam.questions.length}`;
  find("code-title").textContent = `${question.file}, lines ${question.startLine}-${question.endLine}`;
  renderCode(find("code"), exam.files.find((file) => file.path === question.file), question);
  ask();
}

// Called each time Chrome hears more words. The bars jump, and the countdown
// to sending the answer starts again.
function showHeard(text) {
  find("transcript").textContent = text;
  find("countdown").animate([{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], silenceMs());
  for (const bar of find("wave").children) {
    bar.animate([{ transform: `scaleY(${Math.random()})` }, { transform: "scaleY(0.08)" }], 700);
  }
}
for (let i = 0; i < 32; i++) find("wave").append(element("i"));

// Speak the question (or its follow-up), then collect an answer.
async function ask() {
  const myTurn = ++turn;
  listener?.cancel();
  listener = null;

  const followUp = answers[current].followUp;
  const prompt = followUp ? followUp.question : exam.questions[current].question;
  find("question-text").textContent = followUp ? `Follow-up: ${prompt}` : prompt;
  find("transcript").textContent = "";
  find("typed-answer").value = "";
  find("typed-form").hidden = true;

  setState("Speaking");
  await speak(prompt); // the microphone stays off until this finishes
  if (myTurn !== turn) return;

  if (!useVoice) {
    const why = canListen ? "The microphone is not available." : "This browser does not support speech recognition.";
    return showTypedAnswer(`${why} You can type instead.`);
  }

  setState("Listening");
  try {
    listener = listen(showHeard, silenceMs());
    const text = await listener.result;
    if (myTurn !== turn) return;
    if (text) return submitAnswer(text);
    showTypedAnswer("I did not hear anything. Press Repeat to try again, or type your answer.");
  } catch (error) {
    if (myTurn !== turn) return;
    // Keep whatever was heard, so the student can finish it by typing.
    showTypedAnswer(`${error.message} Press Repeat to try again, or type your answer.`);
  }
}

function showTypedAnswer(message) {
  listener = null;
  setState("Waiting for you", message);
  find("typed-answer").value = find("transcript").textContent;
  find("typed-form").hidden = false;
  find("typed-answer").focus();
}

function submitAnswer(text) {
  const answer = answers[current];
  (answer.followUp || answer).transcript = text;
  answer.needsGrading = true; // stays true until grading succeeds
  find("transcript").textContent = text;
  find("typed-form").hidden = true;
  gradeCurrent();
}

async function gradeCurrent() {
  const answer = answers[current];
  setState("Thinking");
  try {
    answer.result = await requestGrade(exam, exam.questions[current], answer);
    answer.needsGrading = false;
  } catch (error) {
    return setState("Grading failed", `${error.message} Your answer is saved.`);
  }

  if (answer.result.followUp && !answer.followUp) {
    answer.followUp = { question: answer.result.followUp, transcript: "" };
    ask();
  } else {
    nextQuestion();
  }
}

function nextQuestion() {
  turn++;
  stopSpeaking();
  listener?.cancel();
  listener = null;
  if (current + 1 < exam.questions.length) showQuestion(current + 1);
  else showResults();
}

find("done-button").addEventListener("click", () => listener?.finish());
find("repeat-button").addEventListener("click", ask);
find("skip-button").addEventListener("click", nextQuestion);
find("retry-button").addEventListener("click", gradeCurrent);
find("typed-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const text = find("typed-answer").value.trim();
  if (text) submitAnswer(text);
});

// ---- Results ----
function showResults(sampleNote = "") {
  renderResults({ exam, answers, sampleNote });
  showScreen("results");
}

find("restart-button").addEventListener("click", () => {
  showMode(); // back from the exam's colours to the chosen examiner
  showScreen("setup");
});
