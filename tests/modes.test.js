import test from "node:test";
import assert from "node:assert/strict";
import { getMode, isAboutCode, findLibraries, namesLibrary, MODE_IDS } from "../lib/modes.js";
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

test("Built with AI recognises questions about code, but not product words", () => {
  const code = "const TodoList = () => {};\nlet activeCount = 0;\nqueueMicrotask(run);";
  for (const question of [
    "Why is queueMicrotask used here?",
    "Why does activecount go down?",
    "Why does this function catch errors?",
    "What happens if the promise never settles?",
  ]) assert.equal(isAboutCode(question, code), true, question);
  for (const question of [
    "Why does the todo list disappear when the page closes?",
    "Why let anyone in without an account, and what could go wrong?",
  ]) assert.equal(isAboutCode(question, code), false, question);
});

test("Built with AI recognises library names, but not local files or everyday words", () => {
  const libraries = findLibraries([
    { path: "src/App.jsx", content: 'import Todo from "./components/Todo";\nimport { nanoid } from "nanoid";\nimport { useQuery } from "@tanstack/react-query";\nimport Link from "next/link";\nconst fs = require("node:fs");' },
    { path: "main.py", content: "import numpy as np\nfrom flask import Flask\nfrom models import User\nimport time" },
    { path: "models.py", content: "" },
    { path: "README.md", content: "Import photos from anywhere.\nimport ant notes from friends" },
  ]);
  assert.deepEqual(libraries, ["nanoid", "react-query", "fs", "numpy", "flask"]);
  assert.equal(namesLibrary("What benefits does using nanoid IDs give?", libraries), true);
  assert.equal(namesLibrary("Why pick React Query for this?", libraries), true);
  assert.equal(namesLibrary("What happens next to a todo when the page closes?", libraries), false);
});
