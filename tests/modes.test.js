import test from "node:test";
import assert from "node:assert/strict";
import { getMode, MODE_IDS } from "../lib/modes.js";
import { mentionsCodeName } from "../api/questions.js";
import { MODES } from "../public/modes.js";

test("the page and the server know the same modes", () => {
  assert.deepEqual(Object.keys(MODES), MODE_IDS);
});

test("only High-level defence is strict", () => {
  assert.deepEqual(MODE_IDS.filter((id) => getMode(id).strict), ["highlevel"]);
});

test("unknown modes are refused", () => {
  for (const id of ["", "easy", "toString", null, 5]) assert.throws(() => getMode(id), { status: 400 });
});

test("Built with AI drops questions that name code, however it is spelled", () => {
  const code = "let activeCount = 0;\nqueueMicrotask(run);\nconst max_size = queue.size;";
  assert.equal(mentionsCodeName("Why is queueMicrotask used here?", code), true);
  assert.equal(mentionsCodeName("Why keep an explicit active count?", code), true);
  assert.equal(mentionsCodeName("What does the max size protect?", code), true);
  assert.equal(mentionsCodeName("Why use a queue instead of running every job at once?", code), false);
  assert.deepEqual(MODE_IDS.filter((id) => getMode(id).noCodeNames), ["aibuilt"]);
});
