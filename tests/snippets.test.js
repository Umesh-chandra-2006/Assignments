import test from "node:test";
import assert from "node:assert/strict";
import { findSnippet } from "../lib/snippets.js";

const FILE = "function a() {\n  return 1;\n}\n\nfunction b() {\n  return  2;\n}";

test("finds the lines and returns the text as it is in the file", () => {
  assert.deepEqual(findSnippet(FILE, "function b() {\nreturn 2;"), {
    startLine: 5, endLine: 6, snippet: "function b() {\n  return  2;",
  });
});

test("rejects text that is missing, repeated, partial or blank", () => {
  assert.equal(findSnippet(FILE, "return 3;"), null);
  assert.equal(findSnippet(FILE, "}"), null); // appears twice
  assert.equal(findSnippet(FILE, "return"), null); // only part of a line
  assert.equal(findSnippet(FILE, "\n  \n"), null);
});
