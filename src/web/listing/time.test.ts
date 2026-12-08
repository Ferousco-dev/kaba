import assert from "node:assert/strict";
import { test } from "node:test";
import { addedAgo, timeLeft } from "./time.ts";

test("timeLeft counts down and stops at expiry", () => {
  assert.equal(timeLeft(60 * 60_000, 0), "Gone in 60 min");
  assert.equal(timeLeft(90_000, 0), "Gone in 1 min");
  assert.equal(timeLeft(30_000, 0), "Gone in under a minute");
  assert.equal(timeLeft(1000, 1000), null);
  assert.equal(timeLeft(1000, 5000), null);
});

test("addedAgo never goes negative", () => {
  assert.equal(addedAgo(0, 30_000), "Added just now");
  assert.equal(addedAgo(0, 5 * 60_000), "Added 5 min ago");
  assert.equal(addedAgo(10_000, 0), "Added just now");
});
