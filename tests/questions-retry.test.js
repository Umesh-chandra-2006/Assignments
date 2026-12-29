// Runs the real /api/questions handler with fake GitHub and LLM responses.
import test from "node:test";
import assert from "node:assert/strict";
import handler from "../api/questions.js";

const FILE = Array.from({ length: 12 }, (_, i) => `const value${i} = compute(${i});`).join("\n");

function fakeQuestion(snippet) {
  return {
    file: "src/app.js",
    snippet,
    question: "What breaks if this line is removed?",
    expectedPoints: ["First point", "Second point"],
    explanation: "It computes a value.",
    difficulty: "easy",
  };
}

const goodQuestion = (line) => fakeQuestion(`const value${line} = compute(${line});`);
const badQuestion = () => fakeQuestion("this text is not in the file");

// Replace fetch. Each LLM call receives the next list from llmReplies.
function useFakeFetch(t, llmReplies) {
  const calls = { llm: 0, prompts: [] };
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.includes("api.github.com")) {
      return Response.json({ tree: [
        { type: "blob", path: "src/app.js", size: FILE.length },
        { type: "blob", path: "README.md", size: 30 },
      ] });
    }
    if (url.endsWith("/README.md")) return new Response("A tool for planning weddings");
    if (url.includes("raw.githubusercontent.com")) return new Response(FILE);

    calls.prompts.push(options.body);
    const questions = llmReplies[calls.llm++];
    return Response.json({ choices: [{ message: { content: JSON.stringify({ questions }) } }] });
  });
  return calls;
}

async function callHandler(mode) {
  process.env.LLM_API_KEY = "fake-key";
  process.env.LLM_MODEL = "fake-model";
  delete process.env.LLM_FALLBACK_API_KEY;

  const res = {
    status(code) { this.statusCode = code; return this; },
    json(data) { this.data = data; },
  };
  await handler({ method: "POST", body: { repoUrl: "https://github.com/owner/repo", mode } }, res);
  return res;
}

test("retries once when fewer than 3 questions are usable, and keeps the good ones", async (t) => {
  const calls = useFakeFetch(t, [
    [goodQuestion(0), goodQuestion(1), badQuestion(), badQuestion()],
    [goodQuestion(1), goodQuestion(2), goodQuestion(3)], // the first is a repeat
  ]);
  const res = await callHandler();

  assert.equal(calls.llm, 2);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.data.questions.map((q) => q.startLine), [1, 2, 3, 4]);
});

test("does not retry when 3 questions are usable", async (t) => {
  const calls = useFakeFetch(t, [[goodQuestion(0), goodQuestion(1), goodQuestion(2)]]);
  const res = await callHandler();

  assert.equal(calls.llm, 1);
  assert.equal(res.data.questions.length, 3);
});

test("stops after one retry and reports an error when nothing is usable", async (t) => {
  const calls = useFakeFetch(t, [[badQuestion()], [badQuestion()], [goodQuestion(0)]]);
  const res = await callHandler();

  assert.equal(calls.llm, 2);
  assert.equal(res.statusCode, 502);
  assert.match(res.data.error, /Could not create questions/);
});

test("Built with AI sees the README and drops questions about code", async (t) => {
  const about = (line, question) => ({ ...goodQuestion(line), decision: "d", question });
  const calls = useFakeFetch(t, [[
    about(0, "Why does this function exist?"),
    about(1, "Why plan weddings without accounts?"),
    about(2, "Who would be hurt if plans were lost?"),
    about(3, "What gets expensive with more couples?"),
    { ...about(4, "Why only weddings?"), file: "README.md", snippet: "A tool for planning weddings" },
  ]]);
  const res = await callHandler("aibuilt");
  assert.deepEqual(res.data.questions.map((q) => q.startLine), [2, 3, 4, 1]);
  assert.equal(res.data.questions[3].file, "README.md");
  assert.match(calls.prompts[0], /planning weddings/);
  assert.match(calls.prompts[0], /never test knowledge of the code/);
});

test("keeps the good questions when the retry fails", async (t) => {
  useFakeFetch(t, [[goodQuestion(0), goodQuestion(1)], null, null]); // null is not a valid reply
  const res = await callHandler();
  assert.equal(res.statusCode, 200);
  assert.equal(res.data.questions.length, 2);
});
