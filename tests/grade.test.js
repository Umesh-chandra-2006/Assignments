import test from "node:test";
import assert from "node:assert/strict";
import handler, { decideVerdict, findIdentifiers, isDontKnow, quoteIsReal } from "../api/grade.js";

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

const covered = (quote) => ({ covered: true, quote, claim: "It keeps going" });
const MISSED = { covered: false, quote: "", claim: "" };
const PARTIAL = {
  points: [covered("The timer, keeps going"), MISSED],
  majorError: false,
  reason: "Close.",
  followUp: "What else happens?",
};
const BOTH = { ...PARTIAL, points: [covered("the timer"), covered("keeps going")] };

test("the verdict comes from covered points and major errors", () => {
  assert.equal(decideVerdict(0, 3, false), "not_defended");
  assert.equal(decideVerdict(1, 3, false), "partial");
  assert.equal(decideVerdict(1, 2, false), "partial"); // exactly half is not enough
  assert.equal(decideVerdict(2, 3, false), "defended");
  assert.equal(decideVerdict(3, 3, true), "partial");
});

test("quotes ignore case, spacing and punctuation, but must be real", () => {
  assert.equal(quoteIsReal("Use State, resets", "so use state resets it"), true);
  assert.equal(quoteIsReal("useState resets", "so use state resets it"), true);
  assert.equal(quoteIsReal("it leaks memory", "so use state resets it"), false);
  assert.equal(quoteIsReal(" ... ", "so use state resets it"), false);
});

test("splits expected points into covered and missed", async (t) => {
  const { data } = await grade(t, ANSWER, PARTIAL);
  assert.equal(data.verdict, "partial");
  assert.deepEqual(data.pointsCovered, ["The timer still fires"]);
  assert.deepEqual(data.pointsMissed, ["Memory leak"]);
  assert.equal(data.followUp, "What else happens?");
});

test("an invented quote does not count", async (t) => {
  const { data } = await grade(t, ANSWER, { ...PARTIAL, points: [covered("it leaks memory"), MISSED] });
  assert.equal(data.verdict, "not_defended");
});

test("naming a topic without a claim does not count", async (t) => {
  const reply = { ...PARTIAL, points: [{ ...covered("the timer"), claim: "" }, MISSED] };
  assert.equal((await grade(t, ANSWER, reply)).data.verdict, "not_defended");
});

test("a quote from the follow-up answer counts", async (t) => {
  const followUp = { question: "What else?", transcript: "memory leaks" };
  const reply = { ...PARTIAL, points: [covered("timer keeps going"), covered("memory leaks")] };
  const { data } = await grade(t, { ...ANSWER, followUp }, reply);
  assert.equal(data.verdict, "defended");
});

test("never asks a second follow-up, or one after a defended or wrong answer", async (t) => {
  const followUp = { question: "What else?", transcript: "memory" };
  assert.equal((await grade(t, { ...ANSWER, followUp }, PARTIAL)).data.followUp, "");
  t.mock.restoreAll();
  assert.equal((await grade(t, ANSWER, BOTH)).data.followUp, "");
  t.mock.restoreAll();
  const wrong = { ...PARTIAL, points: [MISSED, MISSED], majorError: true };
  assert.equal((await grade(t, ANSWER, wrong)).data.followUp, "");
});

test("an invalid LLM reply is retried once, then reported as an error", async (t) => {
  const { statusCode, data, llmCalls } = await grade(t, ANSWER, { ...PARTIAL, points: [MISSED] });
  assert.equal(llmCalls, 2);
  assert.equal(statusCode, 502);
  assert.equal(data.verdict, undefined);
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

test("an appeal is regraded without a follow-up, and cannot add new quotes", async (t) => {
  const reply = { ...PARTIAL, points: [covered("the timer"), covered("memory leaks")] };
  const { data } = await grade(t, { ...ANSWER, appeal: "I also meant memory leaks" }, reply);
  assert.equal(data.verdict, "partial");
  assert.equal(data.followUp, "");
});

test("oversized or missing input is refused before the LLM is called", async (t) => {
  const long = await grade(t, { ...ANSWER, transcript: "a".repeat(5001) }, PARTIAL);
  assert.equal(long.statusCode, 413);
  assert.equal(long.llmCalls, 0);
  t.mock.restoreAll();
  assert.equal((await grade(t, { ...ANSWER, transcript: " " }, PARTIAL)).statusCode, 400);
});
