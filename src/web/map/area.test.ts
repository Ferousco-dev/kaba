import assert from "node:assert/strict";
import { test } from "node:test";
import { areaQuery, wrapLongitude } from "./area.ts";

test("wrapLongitude brings panned longitudes back into range", () => {
  assert.equal(wrapLongitude(10), 10);
  assert.equal(wrapLongitude(190), -170);
  assert.equal(wrapLongitude(-190), 170);
  assert.equal(wrapLongitude(540), 180);
  assert.equal(wrapLongitude(180), 180);
});

test("areaQuery builds west,south,east,north and skips views that are too wide", () => {
  assert.equal(areaQuery({ west: 3.31234567, south: 6.5, east: 3.4, north: 6.6 }), "3.3123,6.5,3.4,6.6");
  assert.equal(areaQuery({ west: 179, south: 0, east: 181, north: 1 }), "179,0,-179,1");
  assert.equal(areaQuery({ west: 0, south: 0, east: 40, north: 1 }), null);
  assert.equal(areaQuery({ west: 0, south: -60, east: 1, north: 60 }), null);
});
