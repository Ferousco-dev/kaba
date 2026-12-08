import assert from "node:assert/strict";
import { test } from "node:test";
import { AppError } from "../shared/errors.ts";
import { parseArea, parseLocation } from "./coordinates.ts";

function code(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (err) {
    return err instanceof AppError ? err.code : "other";
  }
  return undefined;
}

test("parseLocation accepts real coordinates and rounds to 6 decimals", () => {
  assert.deepEqual(parseLocation(6.5243793123, 3.3792057456), { latitude: 6.524379, longitude: 3.379206 });
  assert.deepEqual(parseLocation(-90, 180), { latitude: -90, longitude: 180 });
});

test("parseLocation refuses anything that isn't a finite number in range", () => {
  for (const [lat, lng] of [
    [91, 0],
    [0, -181],
    [Number.NaN, 0],
    [0, Number.POSITIVE_INFINITY],
    ["6.5", 3.3],
    [null, 3],
    [undefined, undefined],
  ]) {
    assert.equal(code(() => parseLocation(lat, lng)), "location_unreadable", `${String(lat)},${String(lng)}`);
  }
});

test("parseArea reads west,south,east,north", () => {
  assert.deepEqual(parseArea("3.3,6.4,3.5,6.6"), { west: 3.3, south: 6.4, east: 3.5, north: 6.6 });
});

test("parseArea handles a box that crosses the 180 degree line", () => {
  assert.deepEqual(parseArea("179,-1,-179,1"), { west: 179, south: -1, east: -179, north: 1 });
});

test("parseArea refuses broken or oversized boxes", () => {
  assert.equal(code(() => parseArea(undefined)), "bad_request");
  assert.equal(code(() => parseArea("1,2,3")), "bad_request");
  assert.equal(code(() => parseArea("1,2,3,x")), "bad_request");
  assert.equal(code(() => parseArea("1,,3,4")), "bad_request");
  assert.equal(code(() => parseArea("0,5,1,4")), "bad_request");
  assert.equal(code(() => parseArea("0,0,200,1")), "bad_request");
  assert.equal(code(() => parseArea("0,0,30,1")), "area_too_large");
  assert.equal(code(() => parseArea("0,0,1,30")), "area_too_large");
  assert.equal(code(() => parseArea("1".repeat(200))), "bad_request");
});
