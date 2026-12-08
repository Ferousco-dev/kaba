import assert from "node:assert/strict";
import { test } from "node:test";
import { plugPlace, plugTitle, SPOTS } from "./campus.ts";

test("a pin on a spot is 'at' it, a short walk away is 'near' it", () => {
  assert.equal(plugTitle(7.51861, 4.52409), "Plug dey at Senate Building");
  assert.equal(plugTitle(7.5184, 4.5239), "Plug dey at Senate Building", "about 30 m away");
  assert.equal(plugTitle(7.5182, 4.5248), "Plug dey near Senate Building", "about 90 m away");
  assert.equal(plugTitle(7.5175, 4.5245), "Plug dey near HSLT");
});

test("far from every spot but on campus says OAU; off campus says here", () => {
  assert.deepEqual(plugPlace(7.535, 4.545), { lead: "Plug dey for", name: "OAU" });
  assert.deepEqual(plugPlace(6.5244, 3.3792), { lead: "Plug dey here", name: null });
  assert.equal(plugTitle(6.5244, 3.3792), "Plug dey here");
});

test("spot names are short enough for a share card and unique", () => {
  const names = SPOTS.map(([name]) => name);
  assert.equal(new Set(names).size, names.length);
  for (const name of names) assert.ok(name.length <= 24, name);
});
