import assert from "node:assert/strict";
import { test } from "node:test";
import { mapAppUrl, navigationLinks } from "./navigation.ts";

test("map links use the place's coordinates", () => {
  assert.equal(mapAppUrl("google", 6.5243, 3.3792), "https://www.google.com/maps/dir/?api=1&destination=6.524300,3.379200");
  assert.equal(mapAppUrl("apple", -33.8688, 151.2093), "https://maps.apple.com/?daddr=-33.868800,151.209300");
});

test("directions offer Google Maps then Apple Maps, nothing else", () => {
  assert.deepEqual(navigationLinks(1, 2).map((l) => l.label), ["Google Maps", "Apple Maps"]);
});
