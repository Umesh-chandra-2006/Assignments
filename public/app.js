const form = document.querySelector("#repo-form");
const urlInput = document.querySelector("#repo-url");
const loadButton = document.querySelector("#load-button");
const statusText = document.querySelector("#status");
const questionList = document.querySelector("#questions");

function showStatus(message, isError = false) {
  statusText.textContent = message;
  statusText.classList.toggle("error", isError);
}

// Create an element. textContent never runs HTML, so repo text is safe to show.
function element(tag, text = "", className = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
}

async function postJson(url, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "The server did not respond properly.");
  return data;
}

function renderQuestion(question) {
  const lines = question.snippet.split("\n");
  const numbered = lines.map((line, i) => `${question.startLine + i}  ${line}`).join("\n");

  // Shown for testing in Phase 1. The exam itself will not reveal these.
  const notes = element("details");
  const points = element("ul");
  points.append(...question.expectedPoints.map((point) => element("li", point)));
  notes.append(element("summary", "Expected points (testing only)"), points, element("p", question.explanation));

  const article = element("article", "", "question");
  article.append(
    element("h2", `${question.id}. ${question.question}`),
    element("p", `${question.file}, lines ${question.startLine}-${question.endLine}, ${question.difficulty}`, "muted"),
    element("pre", numbered),
    notes
  );
  return article;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  loadButton.disabled = true;
  questionList.replaceChildren();
  showStatus("Reading the repo and writing questions. This can take up to a minute.");
  try {
    const exam = await postJson("/api/questions", { repoUrl: urlInput.value });
    questionList.replaceChildren(...exam.questions.map(renderQuestion));
    showStatus(`${exam.questions.length} questions from ${exam.files.length} files in ${exam.repo}.`);
  } catch (error) {
    showStatus(error.message, true);
  } finally {
    loadButton.disabled = false;
  }
});
