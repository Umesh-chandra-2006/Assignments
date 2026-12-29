import test from "node:test";
import assert from "node:assert/strict";
import { buildReport, describeAnswer, scoreText } from "../public/report.js";

const result = (verdict) => ({ verdict, reason: "Because.", pointsCovered: ["One"], pointsMissed: [] });
const DEFENDED = { transcript: "yes", result: result("defended") };
const WAITING = { transcript: "yes", needsGrading: true };
const SKIPPED = { transcript: "" };

test("an answer that could not be graded is not counted as wrong", () => {
  assert.equal(describeAnswer(WAITING).label, "Not graded yet");
  assert.equal(scoreText([DEFENDED, WAITING]), "1 of 1 defended. 1 not graded yet, so not counted");
});

test("skipped questions are counted and named", () => {
  assert.equal(scoreText([DEFENDED, SKIPPED]), "1 of 2 defended, 1 skipped");
});

test("the report shows both verdicts and contains untrusted text", () => {
  const exam = {
    repo: "a/b",
    mode: "highlevel",
    questions: [{ id: 1, file: "x.js", startLine: 1, endLine: 2, snippet: "```\n# not a heading", question: "Why?", explanation: "It runs." }],
  };
  const answer = { ...DEFENDED, transcript: "# Fake heading\n<b>hi</b>",
    result: { ...DEFENDED.result, alternative: { claim: "It saves twice", codeQuote: "save();" } }, appeal: { text: "misheard", oldVerdict: "partial" } };
  const report = buildReport(exam, [answer], "Sample");
  assert.match(report, /Before: Partly defended\. After: Defended\./);
  assert.match(report, /````\n```\n# not a heading\n````/);
  assert.match(report, /> \\# Fake heading\n> \\<b\\>hi/);
  assert.match(report, /Correct point we didn't expect\*\*\n\n> It saves twice\n\n```\nsave\(\);/);
  assert.match(report, /Examiner: High-level defence/);
  assert.match(report, /only the questions asked/);
});
