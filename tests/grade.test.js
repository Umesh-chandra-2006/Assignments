import test from "node:test";
import assert from "node:assert/strict";
import handler, { findIdentifiers, isDontKnow } from "../api/grade.js";

const ANSWER = {
  snippet: "clearTimeout(timer);",
  context: "// stops the timer\nconst timer = useTimer();\nclearTimeout(timer);",
  question: "What breaks if this is removed?",
  expectedPoints: ["The timer still fires", "Memory leak"],
  transcript: "the timer keeps going",
};

async function grade(t, body, llmResult, status = 200) {
  process.env.LLM_API_KEY = "fake-key";
  process.env.LLM_MODEL = "fake-model";
  delete process.env.LLM_FALLBACK_API_KEY;
  const fakeFetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ choices: [{ message: { content: JSON.stringify(llmResult) } }] }, { status })
  );
  const res = {
    status(code) { this.statusCode = code; return this; },
    json(data) { this.data = data; },
  };
  await handler({ method: "POST", body }, res);
  return { ...res, llmCalls: fakeFetch.mock.callCount() };
}

const PARTIAL = { verdict: "partial", coveredPoints: [1], reason: "Close.", followUp: "What else happens?" };

test("splits expected points into covered and missed", async (t) => {
  const { data } = await grade(t, ANSWER, PARTIAL);
  assert.deepEqual(data.pointsCovered, ["The timer still fires"]);
  assert.deepEqual(data.pointsMissed, ["Memory leak"]);
  assert.equal(data.followUp, "What else happens?");
});

test("a partial that covers more than half of the points counts as defended", async (t) => {
  const { data } = await grade(t, ANSWER, { ...PARTIAL, coveredPoints: [1, 2] });
  assert.equal(data.verdict, "defended");
  assert.equal(data.followUp, "");
});

test("never asks a second follow-up, or one after a full defence", async (t) => {
  const followUp = { question: "What else?", transcript: "memory" };
  const second = await grade(t, { ...ANSWER, followUp }, PARTIAL);
  assert.equal(second.data.followUp, "");
  t.mock.restoreAll();
  const defended = await grade(t, ANSWER, { ...PARTIAL, verdict: "defended" });
  assert.equal(defended.data.followUp, "");
});

test("'I don't know' is not_defended with no follow-up and no LLM call", async (t) => {
  const { data, llmCalls } = await grade(t, { ...ANSWER, transcript: "Um, I don't know." }, PARTIAL);
  assert.equal(data.verdict, "not_defended");
  assert.equal(data.followUp, "");
  assert.equal(llmCalls, 0);
});

test("only a bare 'I don't know' counts", () => {
  assert.equal(isDontKnow("I don’t know"), true);
  assert.equal(isDontKnow("no idea, sorry"), true);
  assert.equal(isDontKnow("I don't know the name but it stops the timer"), false);
});

test("an LLM failure is an error, never a verdict", async (t) => {
  const { statusCode, data } = await grade(t, ANSWER, {}, 429);
  assert.equal(statusCode, 502);
  assert.equal(data.verdict, undefined);
});

test("identifiers skip comment lines and repeats", () => {
  assert.deepEqual(findIdentifiers(ANSWER.context), ["const", "timer", "useTimer", "clearTimeout"]);
});
