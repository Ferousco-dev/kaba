import assert from "node:assert/strict";
import { test } from "node:test";
import { googleCopyright, googleTiles } from "./google.ts";

const NOW = Date.UTC(2026, 11, 8);
const DAY = 24 * 60 * 60 * 1000;

function memory() {
  const items = new Map<string, string>();
  return { getItem: (k: string) => items.get(k) ?? null, setItem: (k: string, v: string) => void items.set(k, v) };
}

function fakeFetch(reply: () => Response) {
  const calls: { url: string; body: unknown }[] = [];
  const fn = (async (url: string, init?: RequestInit) => {
    calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : null });
    return reply();
  }) as typeof fetch;
  return { fn, calls };
}

const session = () => Response.json({ session: "sess-1", expiry: String((NOW + 14 * DAY) / 1000) });

test("no key means no Google, and nothing is fetched", async () => {
  const f = fakeFetch(session);
  assert.equal(await googleTiles(undefined, false, { now: NOW, storage: memory(), fetchFn: f.fn }), null);
  assert.equal(f.calls.length, 0);
});

test("a session is made once and reused until a day before it ends", async () => {
  const storage = memory();
  const f = fakeFetch(session);
  const first = await googleTiles("k", false, { now: NOW, storage, fetchFn: f.fn });
  assert.equal(first?.id, "google");
  assert.equal(first?.url, "https://tile.googleapis.com/v1/2dtiles/{z}/{x}/{y}?session=sess-1&key=k");
  assert.deepEqual(f.calls[0]?.body, { mapType: "roadmap", language: "en", region: "NG" });

  await googleTiles("k", false, { now: NOW + 12 * DAY, storage, fetchFn: f.fn });
  assert.equal(f.calls.length, 1, "reused");
  await googleTiles("k", false, { now: NOW + 13 * DAY + 1, storage, fetchFn: f.fn });
  assert.equal(f.calls.length, 2, "renewed near the end");
});

test("dark mode asks Google for dark styles and doesn't reuse the light session", async () => {
  const storage = memory();
  const f = fakeFetch(session);
  await googleTiles("k", false, { now: NOW, storage, fetchFn: f.fn });
  await googleTiles("k", true, { now: NOW, storage, fetchFn: f.fn });
  assert.equal(f.calls.length, 2);
  assert.ok(Array.isArray((f.calls[1]?.body as { styles?: unknown }).styles));
});

test("satellite asks for satellite photos, with one session for light and dark", async () => {
  const storage = memory();
  const f = fakeFetch(session);
  const tiles = await googleTiles("k", true, { mapType: "satellite", now: NOW, storage, fetchFn: f.fn });
  assert.equal(tiles?.id, "google");
  assert.deepEqual(f.calls[0]?.body, { mapType: "satellite", language: "en", region: "NG" }, "no styles on photos");
  await googleTiles("k", false, { mapType: "satellite", now: NOW, storage, fetchFn: f.fn });
  assert.equal(f.calls.length, 1, "reused for light mode");
  await googleTiles("k", false, { mapType: "roadmap", now: NOW, storage, fetchFn: f.fn });
  assert.equal(f.calls.length, 2, "the normal map has its own session");
});

test("any Google failure falls back to the free map", async () => {
  for (const reply of [
    () => new Response("denied", { status: 403 }),
    () => Response.json({ nope: true }),
    () => new Response("not json"),
    () => {
      throw new TypeError("offline");
    },
  ]) {
    assert.equal(await googleTiles("k", false, { now: NOW, storage: memory(), fetchFn: fakeFetch(reply).fn }), null);
  }
});

test("Google's copyright text is shown as text, never as HTML", async () => {
  const tiles = { id: "google" as const, url: "https://tile.googleapis.com/v1/2dtiles/{z}/{x}/{y}?session=s&key=k", subdomains: "", maxZoom: 21, attribution: "Google Maps" };
  const f = fakeFetch(() => Response.json({ copyright: 'Map data ©2026 <img src=x onerror="alert(1)">' }));
  const text = await googleCopyright(tiles, { zoom: 17.2, north: 7.52, south: 7.51, east: 4.53, west: 4.52 }, f.fn);
  assert.equal(text, "Map data ©2026 &lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
  const url = new URL(f.calls[0]?.url ?? "");
  assert.equal(url.pathname, "/tile/v1/viewport");
  assert.equal(url.searchParams.get("session"), "s");
  assert.equal(url.searchParams.get("zoom"), "17");
});
