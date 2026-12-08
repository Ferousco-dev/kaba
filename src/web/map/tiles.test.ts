import assert from "node:assert/strict";
import { test } from "node:test";
import { FALLBACK_TILES, PRIMARY_TILES, shouldFallBack } from "./tiles.ts";

test("the map moves to the backup tiles only when the main ones keep failing", () => {
  assert.equal(shouldFallBack(0, 0), false);
  assert.equal(shouldFallBack(0, 3), false, "a few blips are normal");
  assert.equal(shouldFallBack(0, 4), true, "nothing loads at all");
  assert.equal(shouldFallBack(30, 5), false, "most tiles are loading fine");
  assert.equal(shouldFallBack(3, 10), true, "most tiles are failing");
});

test("both tile sources credit OpenStreetMap", () => {
  for (const source of [PRIMARY_TILES, FALLBACK_TILES]) assert.match(source.attribution, /OpenStreetMap/);
  assert.match(FALLBACK_TILES.attribution, /OSM France/);
});
