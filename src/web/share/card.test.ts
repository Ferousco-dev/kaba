import assert from "node:assert/strict";
import { test } from "node:test";
import { fitSize } from "./card.ts";

test("a long place name gets a smaller font so it fits the card", () => {
  const width = (chars: number) => (size: number) => chars * size * 0.55;
  assert.equal(fitSize(width(10), 96, 48, 900), 96, "short names stay big");
  assert.equal(fitSize(width(22), 96, 48, 900), 72);
  assert.equal(fitSize(width(80), 96, 48, 900), 48, "never smaller than the minimum");
});
