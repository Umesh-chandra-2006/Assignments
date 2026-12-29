import test from "node:test";
import assert from "node:assert/strict";
import { isSourceFile, loadRepoFiles, parseRepoUrl, scoreFile } from "../lib/github.js";

test("accepts normal GitHub repo URLs", () => {
  const expected = { owner: "tj", repo: "commander.js" };
  assert.deepEqual(parseRepoUrl("https://github.com/tj/commander.js"), expected);
  assert.deepEqual(parseRepoUrl(" http://www.github.com/tj/commander.js.git "), expected);
  assert.deepEqual(parseRepoUrl("https://github.com/tj/commander.js/"), expected);
});

test("rejects anything else", () => {
  const bad = [
    "", null, 42, "tj/commander.js", "https://gitlab.com/a/b", "https://github.com/a",
    "https://github.com/a/b/tree/main", "https://github.com.evil.com/a/b",
    "https://evil.com/github.com/a/b", "https://github.com/a/..", "https://github.com/a/b?x=1",
    "https://user@github.com/a/b",
  ];
  for (const url of bad) assert.throws(() => parseRepoUrl(url), { status: 400 }, String(url));
});

const file = (path, size = 1000) => ({ type: "blob", path, size });

test("keeps source files and skips everything else", () => {
  for (const path of ["index.js", "src/app.tsx", "lib/deep/x.py"]) assert.equal(isSourceFile(file(path)), true, path);
  for (const path of [
    "node_modules/a/index.js", "dist/app.js", "app.min.js", "package-lock.json", "yarn.lock",
    "logo.png", "README.md", "types.d.ts", "Makefile", "test/app.js",
  ]) assert.equal(isSourceFile(file(path)), false, path);
});

test("skips folders, empty files and files over 40 KB", () => {
  assert.equal(isSourceFile({ type: "tree", path: "a.js" }), false);
  assert.equal(isSourceFile(file("a.js", 0)), false);
  assert.equal(isSourceFile(file("a.js", 40 * 1024)), true);
  assert.equal(isSourceFile(file("a.js", 40 * 1024 + 1)), false);
});

test("main source files score above tests and config", () => {
  assert.ok(scoreFile(file("src/index.js")) > scoreFile(file("webpack.config.js")));
  assert.ok(scoreFile(file("src/index.js")) > scoreFile(file("src/index.test.js")));
});

test("explains missing, empty and rate-limited repos (fake GitHub replies)", async (t) => {
  for (const [githubStatus, status, message] of [[404, 404, /private/], [409, 422, /empty/], [403, 429, /limit/]]) {
    t.mock.method(globalThis, "fetch", async () => new Response("{}", { status: githubStatus }));
    await assert.rejects(loadRepoFiles("https://github.com/a/b"), (error) => error.status === status && message.test(error.message));
    t.mock.restoreAll();
  }
});
