// The results screen: heatmap, details panel, appeals and the report download.
import { requestGrade } from "./server.js";
import { element } from "./ui.js";
import { MODES } from "./modes.js";
import { buildReport, describeAnswer, scoreText, verdictLabel } from "./report.js";

const find = (id) => document.getElementById(id);

let exam;
let answers;
let sampleNote;
let selected; // index of the question shown in the details panel

export function renderResults(data) {
  ({ exam, answers, sampleNote } = data);
  find("results-title").textContent = `${MODES[exam.mode].name}: ${exam.repo}`;
  find("results-note").textContent = sampleNote;
  find("results-note").hidden = !sampleNote;
  selected = 0;
  update();
}

// Redraw everything after a click, a retry or an appeal.
function update() {
  find("score").textContent = scoreText(answers);
  const examined = exam.files.filter((file) => exam.questions.some((q) => q.file === file.path));
  find("heatmap").replaceChildren(...examined.flatMap(renderFile));
  find("question-nav").replaceChildren(...exam.questions.map(renderNumber));
  select(selected);
}

// ---- Moving between questions ----
function renderNumber(question, index) {
  const { style, label } = describeAnswer(answers[index]);
  const button = element("button", String(question.id), `number ${style}`);
  button.setAttribute("aria-label", `Question ${question.id}: ${label}`);
  button.dataset.index = index;
  button.addEventListener("click", () => showAnswer(index));
  return button;
}

// Show one question's result, and mark it in the heatmap and the number row.
function select(index) {
  selected = index;
  document.querySelectorAll(".block, .number").forEach((button) => {
    button.setAttribute("aria-pressed", String(Number(button.dataset.index) === index));
  });
  find("previous-result").disabled = index === 0;
  find("next-result").disabled = index === exam.questions.length - 1;
  renderDetails();
}

// The same, and also bring its code into view.
function showAnswer(index) {
  select(index);
  find("details").scrollTop = 0;
  // On narrow screens the code is below the answer, so scrolling would hide the answer.
  if (innerWidth > 860) document.querySelector(`.block[data-index="${index}"]`).scrollIntoView({ block: "center" });
}

find("previous-result").addEventListener("click", () => showAnswer(selected - 1));
find("next-result").addEventListener("click", () => showAnswer(selected + 1));

// ---- Heatmap ----
function renderLines(lines, firstNumber) {
  return lines.map((line, i) => {
    const row = element("span", "", "line");
    row.append(element("span", String(firstNumber + i), "line-number"), element("code", line));
    return row;
  });
}

// Lines that no question covered: uncoloured, folded away and labelled.
function renderUnexamined(lines, start, end) {
  const section = element("details");
  const box = element("div", "", "lines");
  box.append(...renderLines(lines.slice(start - 1, end), start));
  const range = start === end ? `Line ${start}` : `Lines ${start}-${end}`;
  section.append(element("summary", `${range}: not examined`), box);
  return section;
}

function renderBlock(question, index) {
  const { style, label } = describeAnswer(answers[index]);
  const block = element("button", "", `block ${style}`);
  block.dataset.index = index;
  block.append(
    element("span", `${question.id}. ${label}`, "verdict"),
    ...renderLines(question.snippet.split("\n"), question.startLine)
  );
  block.addEventListener("click", () => select(index));
  return block;
}

function renderFile(file) {
  const lines = file.content.split("\n");
  const nodes = [element("h3", file.path)];
  let next = 1; // the first line not drawn yet

  const questions = exam.questions
    .filter((question) => question.file === file.path)
    .sort((a, b) => a.startLine - b.startLine);
  for (const question of questions) {
    if (question.startLine > next) nodes.push(renderUnexamined(lines, next, question.startLine - 1));
    nodes.push(renderBlock(question, exam.questions.indexOf(question)));
    next = question.endLine + 1;
  }
  if (next <= lines.length) nodes.push(renderUnexamined(lines, next, lines.length));
  return nodes;
}

// ---- Details ----
function bullets(items) {
  const listNode = element("ul");
  listNode.append(...(items.length ? items : ["None"]).map((item) => element("li", item)));
  return listNode;
}

function renderDetails() {
  const question = exam.questions[selected];
  const answer = answers[selected];
  const { style, label } = describeAnswer(answer);
  const nodes = [
    element("h3", `${question.id}. ${question.question}`),
    element("p", label, `badge ${style}`),
    element("h4", "Your answer"),
    element("p", answer.transcript || "(no answer)"),
  ];
  if (answer.followUp) {
    nodes.push(element("h4", `Follow-up: ${answer.followUp.question}`), element("p", answer.followUp.transcript || "(skipped)"));
  }
  if (answer.result && !answer.needsGrading) {
    nodes.push(
      element("h4", "Reason"), element("p", answer.result.reason),
      element("h4", "Points covered"), bullets(answer.result.pointsCovered),
      element("h4", "Points missed"), bullets(answer.result.pointsMissed)
    );
    const { alternative } = answer.result;
    if (alternative) {
      nodes.push(
        element("h4", "Correct point we didn't expect"),
        element("p", alternative.claim),
        element("p", "Supported by this code:", "muted"),
        element("pre", alternative.codeQuote)
      );
    }
  }
  nodes.push(element("h4", "About this code"), element("p", question.explanation));

  if (answer.needsGrading) nodes.push(renderRetry(question, answer));
  else if (answer.appeal) nodes.push(...renderAppealResult(answer));
  else if (answer.result && answer.result.verdict !== "defended") nodes.push(renderAppealForm(question, answer));
  find("details").replaceChildren(...nodes);
}

// Run a grading request from a button. If it fails, nothing is changed.
async function gradeFromButton(button, message, question, answer, appeal, onSuccess) {
  button.disabled = true;
  message.textContent = "Grading";
  try {
    const result = await requestGrade(exam, question, answer, appeal);
    onSuccess(result);
    update();
  } catch (error) {
    button.disabled = false;
    message.textContent = `${error.message} Nothing was lost. Try again.`;
  }
}

function renderRetry(question, answer) {
  const box = element("div");
  const button = element("button", "Retry grading");
  const message = element("p");
  button.addEventListener("click", () =>
    // The exam is over, so any follow-up suggested here is not asked.
    gradeFromButton(button, message, question, answer, "", (result) => {
      answer.result = result;
      answer.needsGrading = false;
    })
  );
  box.append(button, message);
  return box;
}

function renderAppealForm(question, answer) {
  const box = element("details");
  const form = element("form");
  const label = element("label", "Why is this unfair? For example, was a word misheard?");
  const input = element("textarea");
  const button = element("button", "Regrade once");
  const message = element("p");
  input.id = "appeal-text";
  input.rows = 3;
  input.maxLength = 1000;
  input.required = true;
  label.htmlFor = input.id;

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    gradeFromButton(button, message, question, answer, text, (result) => {
      answer.appeal = { text, oldVerdict: answer.result.verdict };
      answer.result = result;
    });
  });
  form.append(label, input, button, message);
  box.append(element("summary", "That's unfair"), form);
  return box;
}

function renderAppealResult(answer) {
  const { text, oldVerdict } = answer.appeal;
  return [
    element("h4", "Regraded"),
    element("p", `Before: ${verdictLabel(oldVerdict)}. After: ${verdictLabel(answer.result.verdict)}.`),
    element("p", `You said: ${text}`),
  ];
}

// ---- Report ----
find("download-button").addEventListener("click", () => {
  const file = new Blob([buildReport(exam, answers, sampleNote)], { type: "text/markdown" });
  const link = element("a");
  link.href = URL.createObjectURL(file);
  link.download = `defend-your-code-${exam.repo.replace(/[^\w.-]/g, "-")}.md`;
  link.click();
  URL.revokeObjectURL(link.href);
});
