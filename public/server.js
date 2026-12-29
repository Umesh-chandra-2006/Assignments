// Calls to our own server.
const CONTEXT_LINES = 20;

async function postJson(url, body) {
  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Could not reach the server. Check your connection.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || "The server did not respond properly.");
  return data;
}

export function requestQuestions(repoUrl, mode) {
  return postJson("/api/questions", { repoUrl, mode });
}

// Sends only the snippet and nearby lines, never the whole file.
export function requestGrade(exam, question, answer, appeal = "") {
  const lines = exam.files.find((file) => file.path === question.file).content.split("\n");
  const from = Math.max(0, question.startLine - 1 - CONTEXT_LINES);
  const context = lines.slice(from, question.endLine + CONTEXT_LINES).join("\n");

  return postJson("/api/grade", {
    mode: exam.mode,
    snippet: question.snippet,
    context,
    question: question.question,
    expectedPoints: question.expectedPoints,
    transcript: answer.transcript,
    // A skipped follow-up has no transcript, so it is left out.
    followUp: answer.followUp?.transcript ? answer.followUp : undefined,
    appeal,
  });
}

export async function loadSavedFile(name) {
  const response = await fetch(name);
  if (!response.ok) throw new Error("The sample could not be loaded.");
  return response.json();
}
