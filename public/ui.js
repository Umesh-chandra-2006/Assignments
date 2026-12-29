// Helpers that build page elements.

// textContent never runs HTML, so repo text and transcripts are safe to show.
export function element(tag, text = "", className = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
}

// Show a whole file with line numbers, highlighting the question's lines.
export function renderCode(container, file, question) {
  const rows = file.content.split("\n").map((line, index) => {
    const number = index + 1;
    const isCurrent = number >= question.startLine && number <= question.endLine;
    const row = element("div", "", isCurrent ? "line current" : "line");
    row.append(element("span", String(number), "line-number"), element("code", line));
    return row;
  });
  container.replaceChildren(...rows);

  // Scroll the code box only, not the page, leaving a few lines above.
  const firstRow = rows[question.startLine - 1];
  container.scrollTop = firstRow.offsetTop - 80;
}

const LABELS = {
  defended: "Defended",
  partial: "Partly defended",
  not_defended: "Not defended",
};

export function verdictLabel(answer) {
  if (answer.needsGrading) return "Not graded yet";
  return answer.result ? LABELS[answer.result.verdict] : "Skipped";
}

// One finished question. onRetry is used only if its grading failed.
export function renderResult(question, answer, onRetry) {
  const article = element("article", "", "result");
  article.append(
    element("h3", `${question.id}. ${question.question}`),
    element("p", `${question.file}, lines ${question.startLine}-${question.endLine}`, "muted"),
    element("p", verdictLabel(answer), "verdict")
  );
  if (answer.transcript) article.append(element("p", `Your answer: ${answer.transcript}`));
  if (answer.followUp) {
    article.append(element("p", `Follow-up: ${answer.followUp.question}`));
    article.append(element("p", `Your answer: ${answer.followUp.transcript || "(skipped)"}`));
  }
  if (answer.needsGrading) {
    const button = element("button", "Retry grading");
    button.addEventListener("click", () => onRetry(button));
    article.append(button);
  } else if (answer.result) {
    article.append(element("p", answer.result.reason));
  }
  return article;
}
