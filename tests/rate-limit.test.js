import test from "node:test";
import assert from "node:assert/strict";
import { checkRateLimit } from "../lib/rate-limit.js";

const from = (ip) => ({ headers: { "x-real-ip": ip } });

test("blocks after the limit, per visitor and per route, until time passes", () => {
  for (let i = 0; i < 3; i++) checkRateLimit(from("1.1.1.1"), "grade", 3, 1000);
  assert.throws(() => checkRateLimit(from("1.1.1.1"), "grade", 3, 1000), { status: 429 });
  checkRateLimit(from("2.2.2.2"), "grade", 3, 1000);
  checkRateLimit(from("1.1.1.1"), "questions", 3, 1000);
  checkRateLimit(from("1.1.1.1"), "grade", 3, 1000 + 10 * 60 * 1000);
});
