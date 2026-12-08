import assert from "node:assert/strict";
import { test } from "node:test";
import type { AreaResponse, ListingResponse, StartUploadResponse } from "../shared/api.ts";
import { LISTING_LIFETIME_MS } from "../shared/limits.ts";
import { createApp } from "./app.ts";
import { runCleanup, UPLOAD_GRACE_MS } from "./modules/expiration/cleanup.ts";
import { MAX_LISTINGS_PER_VISITOR } from "./modules/listings/service.ts";
import { UPLOAD_WINDOW_MS } from "./modules/uploads/service.ts";
import { jpegBytes, TEST_ORIGIN, testDeps, type TestDeps, webpBytes } from "./test-support/fakes.ts";

const LAGOS = { latitude: 6.5244, longitude: 3.3792 };
const LAGOS_BOX = "3.3,6.5,3.4,6.6";

function setup(overrides: Parameters<typeof testDeps>[0] = {}) {
  const deps = testDeps(overrides);
  const app = createApp(() => deps);
  const call = (path: string, init: RequestInit & { ip?: string } = {}) => {
    const headers = new Headers(init.headers);
    headers.set("cf-connecting-ip", init.ip ?? "203.0.113.7");
    return app.request(path, { ...init, headers });
  };
  const post = (path: string, body: unknown, ip?: string) =>
    call(path, {
      method: "POST",
      body: JSON.stringify(body),
      headers: { "content-type": "application/json", origin: TEST_ORIGIN },
      ...(ip ? { ip } : {}),
    });
  return { deps, call, post };
}

type Harness = ReturnType<typeof setup>;

async function startUpload(h: Harness, sizes = { photo: 5000, thumb: 800 }, ip?: string): Promise<StartUploadResponse> {
  const res = await h.post("/api/uploads", { photoType: "image/webp", photoSize: sizes.photo, thumbSize: sizes.thumb }, ip);
  assert.equal(res.status, 201);
  return (await res.json()) as StartUploadResponse;
}

async function uploadPart(h: Harness, url: string, bytes: Uint8Array, type = "image/webp", ip?: string) {
  return h.call(url, {
    method: "PUT",
    body: bytes,
    headers: { "content-type": type, "content-length": String(bytes.byteLength), origin: TEST_ORIGIN },
    ...(ip ? { ip } : {}),
  });
}

async function share(h: Harness, ip?: string): Promise<ListingResponse> {
  const upload = await startUpload(h, undefined, ip);
  assert.equal((await uploadPart(h, upload.photo.url, webpBytes(5000), "image/webp", ip)).status, 200);
  assert.equal((await uploadPart(h, upload.thumb.url, webpBytes(800), "image/webp", ip)).status, 200);
  const res = await h.post("/api/listings", { uploadId: upload.uploadId, ...LAGOS }, ip);
  assert.equal(res.status, 201);
  return (await res.json()) as ListingResponse;
}

async function area(h: Harness, box = LAGOS_BOX): Promise<AreaResponse> {
  const res = await h.call(`/api/listings?bbox=${box}`);
  assert.equal(res.status, 200);
  return (await res.json()) as AreaResponse;
}

function rowCount(deps: TestDeps, table: "listings" | "uploads"): Promise<{ n: number } | null> {
  return deps.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>();
}

test("a photo can be shared and then found on the map, by link and as an image", async () => {
  const h = setup();
  const { listing } = await share(h);

  assert.equal(listing.expiresAt - listing.createdAt, LISTING_LIFETIME_MS);
  assert.match(listing.token, /^[A-Za-z0-9_-]{22}$/);

  const found = await area(h);
  assert.deepEqual(found.listings.map((l) => l.token), [listing.token]);
  assert.equal(found.truncated, false);

  const one = await h.call(`/api/listings/${listing.token}`);
  assert.equal(one.status, 200);
  assert.deepEqual(((await one.json()) as ListingResponse).listing, listing);

  const thumb = await h.call(`/api/listings/${listing.token}/photo?size=thumb`);
  assert.equal(thumb.status, 200);
  assert.equal(thumb.headers.get("content-type"), "image/webp");
  assert.equal((await thumb.arrayBuffer()).byteLength, 800);
  assert.equal(thumb.headers.get("cache-control"), "public, max-age=600");

  const full = await h.call(`/api/listings/${listing.token}/photo?size=full`);
  assert.equal((await full.arrayBuffer()).byteLength, 5000);
});

test("the server sets the expiry; a client can't extend it", async () => {
  const h = setup();
  const upload = await startUpload(h);
  await uploadPart(h, upload.photo.url, webpBytes(5000));
  await uploadPart(h, upload.thumb.url, webpBytes(800));
  const res = await h.post("/api/listings", { uploadId: upload.uploadId, ...LAGOS, expiresAt: Date.UTC(2099, 0, 1) });
  const { listing } = (await res.json()) as ListingResponse;
  assert.equal(listing.expiresAt, h.deps.clock.now + LISTING_LIFETIME_MS);
});

test("an expired listing is hidden at once, before any cleanup runs", async () => {
  const h = setup();
  const { listing } = await share(h);
  h.deps.clock.now = listing.expiresAt;

  assert.deepEqual((await area(h)).listings, []);
  assert.equal((await h.call(`/api/listings/${listing.token}`)).status, 404);
  const photo = await h.call(`/api/listings/${listing.token}/photo`);
  assert.equal(photo.status, 404);
  assert.equal(((await photo.json()) as { error: string }).error, "not_found");
  assert.equal((await rowCount(h.deps, "listings"))?.n, 1, "the row is still there; reads alone hide it");
});

test("photo caching never outlives the listing", async () => {
  const h = setup();
  const { listing } = await share(h);
  h.deps.clock.now = listing.expiresAt - 42_500;
  const photo = await h.call(`/api/listings/${listing.token}/photo`);
  assert.equal(photo.headers.get("cache-control"), "public, max-age=42");
});

test("cleanup removes expired listings and their photos, and is safe to run twice", async () => {
  const h = setup();
  const old = await share(h);
  h.deps.clock.now += 30 * 60 * 1000;
  const fresh = await share(h);
  assert.equal(h.deps.photos.files.size, 4);

  h.deps.clock.now = old.listing.expiresAt + 1;
  assert.deepEqual(await runCleanup(h.deps), { listings: 1, uploads: 0, failed: false });
  assert.equal(h.deps.photos.files.size, 2);
  assert.deepEqual((await area(h)).listings.map((l) => l.token), [fresh.listing.token]);

  assert.deepEqual(await runCleanup(h.deps), { listings: 0, uploads: 0, failed: false });
  assert.equal((await rowCount(h.deps, "listings"))?.n, 1);
});

test("if photos can't be removed, rows stay so the next run retries", async () => {
  const h = setup();
  const { listing } = await share(h);
  h.deps.clock.now = listing.expiresAt;
  h.deps.photos.failRemoves = true;

  assert.equal((await runCleanup(h.deps)).failed, true);
  assert.equal((await rowCount(h.deps, "listings"))?.n, 1);

  h.deps.photos.failRemoves = false;
  assert.equal((await runCleanup(h.deps)).listings, 1);
  assert.equal(h.deps.photos.files.size, 0);
});

test("abandoned uploads are cleaned up after their window and grace period", async () => {
  const h = setup();
  const upload = await startUpload(h);
  await uploadPart(h, upload.photo.url, webpBytes(5000));

  h.deps.clock.now += UPLOAD_WINDOW_MS + UPLOAD_GRACE_MS - 1;
  assert.equal((await runCleanup(h.deps)).uploads, 0, "still inside the grace period");

  h.deps.clock.now += 1;
  assert.equal((await runCleanup(h.deps)).uploads, 1);
  assert.equal(h.deps.photos.files.size, 0);
});

test("an upload can't be published after its window closes", async () => {
  const h = setup();
  const upload = await startUpload(h);
  await uploadPart(h, upload.photo.url, webpBytes(5000));
  await uploadPart(h, upload.thumb.url, webpBytes(800));
  h.deps.clock.now += UPLOAD_WINDOW_MS;
  const res = await h.post("/api/listings", { uploadId: upload.uploadId, ...LAGOS });
  assert.equal(res.status, 409);
  assert.equal(((await res.json()) as { error: string }).error, "upload_missing");
});

test("an upload can be published only once", async () => {
  const h = setup();
  const upload = await startUpload(h);
  await uploadPart(h, upload.photo.url, webpBytes(5000));
  await uploadPart(h, upload.thumb.url, webpBytes(800));
  const [a, b] = await Promise.all([
    h.post("/api/listings", { uploadId: upload.uploadId, ...LAGOS }),
    h.post("/api/listings", { uploadId: upload.uploadId, ...LAGOS }),
  ]);
  assert.deepEqual([a.status, b.status].sort(), [201, 409]);
  assert.equal((await rowCount(h.deps, "listings"))?.n, 1);
});

test("only the visitor who started an upload can publish it", async () => {
  const h = setup();
  const upload = await startUpload(h);
  await uploadPart(h, upload.photo.url, webpBytes(5000));
  await uploadPart(h, upload.thumb.url, webpBytes(800));
  const res = await h.post("/api/listings", { uploadId: upload.uploadId, ...LAGOS }, "198.51.100.9");
  assert.equal(res.status, 409);
});

test("a file that isn't the declared photo is thrown away", async () => {
  const h = setup();
  const upload = await startUpload(h);
  await h.deps.photos.put(`photos/${upload.uploadId}/full`, jpegBytes(5000).buffer as ArrayBuffer, "image/webp");
  await uploadPart(h, upload.thumb.url, webpBytes(800));
  const res = await h.post("/api/listings", { uploadId: upload.uploadId, ...LAGOS });
  assert.equal(res.status, 422);
  assert.equal(((await res.json()) as { error: string }).error, "photo_unreadable");
  assert.equal(h.deps.photos.files.size, 0);
  assert.equal((await rowCount(h.deps, "uploads"))?.n, 0);
});

test("publishing before the photos arrive asks to try again", async () => {
  const h = setup();
  const upload = await startUpload(h);
  const res = await h.post("/api/listings", { uploadId: upload.uploadId, ...LAGOS });
  assert.equal(res.status, 409);
});

test("upload size and type limits are enforced by the server", async () => {
  const h = setup();
  const tooBig = await h.post("/api/uploads", { photoType: "image/webp", photoSize: 5_000_000, thumbSize: 800 });
  assert.equal(tooBig.status, 413);
  const svg = await h.post("/api/uploads", { photoType: "image/svg+xml", photoSize: 100, thumbSize: 100 });
  assert.equal(svg.status, 422);
  const zero = await h.post("/api/uploads", { photoType: "image/webp", photoSize: 0, thumbSize: 100 });
  assert.equal(zero.status, 400);

  const upload = await startUpload(h);
  const wrongLength = await uploadPart(h, upload.photo.url, webpBytes(6000));
  assert.equal(wrongLength.status, 422);
});

test("each visitor can share only so many places an hour", async () => {
  const h = setup();
  for (let i = 0; i < MAX_LISTINGS_PER_VISITOR; i++) await share(h);
  const upload = await startUpload(h);
  await uploadPart(h, upload.photo.url, webpBytes(5000));
  await uploadPart(h, upload.thumb.url, webpBytes(800));
  const res = await h.post("/api/listings", { uploadId: upload.uploadId, ...LAGOS });
  assert.equal(res.status, 429);
  assert.equal(((await res.json()) as { error: string }).error, "posting_limit");

  await share(h, "198.51.100.9");
});

test("writes from another site are refused", async () => {
  const h = setup();
  const res = await h.call("/api/uploads", {
    method: "POST",
    body: JSON.stringify({ photoType: "image/webp", photoSize: 10, thumbSize: 10 }),
    headers: { "content-type": "application/json", origin: "https://evil.example" },
  });
  assert.equal(res.status, 403);
  assert.equal(res.headers.get("access-control-allow-origin"), null);
});

test("rate limits answer with a plain message", async () => {
  const h = setup({ limiters: { create: { limit: async () => ({ success: false }) }, read: { limit: async () => ({ success: false }) }, photo: { limit: async () => ({ success: true }) } } });
  const res = await h.call(`/api/listings?bbox=${LAGOS_BOX}`);
  assert.equal(res.status, 429);
  const body = (await res.json()) as { ok: boolean; error: string; message: string };
  assert.equal(body.ok, false);
  assert.equal(body.error, "too_many_requests");
});

test("the map list answers 304 when nothing changed, and changes when a pin expires", async () => {
  const h = setup();
  const { listing } = await share(h);
  const first = await h.call(`/api/listings?bbox=${LAGOS_BOX}`);
  const etag = first.headers.get("etag") ?? "";
  assert.equal(first.headers.get("cache-control"), "private, no-cache");

  const again = await h.call(`/api/listings?bbox=${LAGOS_BOX}`, { headers: { "if-none-match": etag } });
  assert.equal(again.status, 304);

  h.deps.clock.now = listing.expiresAt;
  const after = await h.call(`/api/listings?bbox=${LAGOS_BOX}`, { headers: { "if-none-match": etag } });
  assert.equal(after.status, 200);
  assert.deepEqual(((await after.json()) as AreaResponse).listings, []);
});

test("listings outside the box are not returned", async () => {
  const h = setup();
  await share(h);
  assert.deepEqual((await area(h, "10,10,11,11")).listings, []);
  assert.equal((await h.call("/api/listings?bbox=0,0,40,40")).status, 400);
});

test("unknown or malformed tokens look the same as expired ones", async () => {
  const h = setup();
  for (const token of ["abc", "A".repeat(22), "../../etc/passwd"]) {
    const res = await h.call(`/api/listings/${encodeURIComponent(token)}`);
    assert.equal(res.status, 404);
  }
});

test("unexpected errors are masked and never leak internals", async () => {
  const deps = testDeps();
  const broken = { ...deps, db: { prepare() { throw Object.assign(new Error("SQLITE_ERROR near secret_table"), { code: "SQLITE_ERROR" }); } } as unknown as D1Database };
  const app = createApp(() => broken);
  const res = await app.request(`/api/listings?bbox=${LAGOS_BOX}`, { headers: { "cf-connecting-ip": "203.0.113.7" } });
  assert.equal(res.status, 500);
  const text = await res.text();
  assert.doesNotMatch(text, /SQLITE|secret_table|stack/i);
  assert.equal(JSON.parse(text).error, "server_error");
  assert.ok(res.headers.get("x-request-id"));
  assert.equal(res.headers.get("cache-control"), "no-store");
});

test("the local upload route is off unless local uploads are on", async () => {
  const h = setup({ localUploads: false });
  const res = await h.call("/api/dev-uploads/abc/photo", { method: "PUT", body: "x", headers: { origin: TEST_ORIGIN } });
  assert.equal(res.status, 404);
});

test("a place can be added with only a location", async () => {
  const h = setup();
  const res = await h.post("/api/listings", LAGOS);
  assert.equal(res.status, 201);
  const { listing } = (await res.json()) as ListingResponse;
  assert.equal(listing.hasPhoto, false);
  assert.equal(listing.note, null);
  assert.equal((await h.call(`/api/listings/${listing.token}/photo`)).status, 404);
  assert.deepEqual((await area(h)).listings, [listing]);
});

test("a note is cleaned and kept as plain text", async () => {
  const h = setup();
  const res = await h.post("/api/listings", { ...LAGOS, note: "  Rice‮ dey   cheap\r\n\r\n\r\n<b>here</b>\u0000  " });
  const { listing } = (await res.json()) as ListingResponse;
  assert.equal(listing.note, "Rice dey cheap\n\n<b>here</b>");

  const blank = (await (await h.post("/api/listings", { ...LAGOS, note: "   " })).json()) as ListingResponse;
  assert.equal(blank.listing.note, null);
});

test("notes that are too long or not text are refused", async () => {
  const h = setup();
  const long = await h.post("/api/listings", { ...LAGOS, note: "a".repeat(281) });
  assert.equal(long.status, 400);
  assert.equal(((await long.json()) as { error: string }).error, "note_too_long");
  assert.equal((await h.post("/api/listings", { ...LAGOS, note: { html: "x" } })).status, 400);
  assert.equal((await h.post("/api/listings", { ...LAGOS, note: "😀".repeat(280) })).status, 201, "emoji count as one character each");
});

test("a place with a photo and a note keeps both", async () => {
  const h = setup();
  const upload = await startUpload(h);
  await uploadPart(h, upload.photo.url, webpBytes(5000));
  await uploadPart(h, upload.thumb.url, webpBytes(800));
  const res = await h.post("/api/listings", { ...LAGOS, uploadId: upload.uploadId, note: "Tomatoes 2k a basket" });
  const { listing } = (await res.json()) as ListingResponse;
  assert.equal(listing.hasPhoto, true);
  assert.equal(listing.note, "Tomatoes 2k a basket");
  const [found] = (await area(h)).listings;
  assert.equal(found?.hasPhoto, true);
});

test("places without photos are cleaned up too", async () => {
  const h = setup();
  const { listing } = (await (await h.post("/api/listings", LAGOS)).json()) as ListingResponse;
  h.deps.clock.now = listing.expiresAt;
  assert.equal((await runCleanup(h.deps)).listings, 1);
});

test("a song downloads whole, and range requests still work", async () => {
  const h = setup();
  const song = new Uint8Array(1_200_000).map((_, i) => i % 251);
  await h.deps.photos.put("music/appreciation.mp3", song.buffer as ArrayBuffer, "audio/mpeg");

  const whole = await h.call("/api/music/appreciation");
  assert.equal(whole.status, 200);
  assert.equal(whole.headers.get("content-length"), "1200000");
  assert.equal(whole.headers.get("content-type"), "audio/mpeg");
  assert.match(whole.headers.get("cache-control") ?? "", /max-age=604800/);
  assert.deepEqual(new Uint8Array(await whole.arrayBuffer()), song);

  const first = await h.call("/api/music/appreciation", { headers: { range: "bytes=0-" } });
  assert.equal(first.status, 206);
  assert.equal(first.headers.get("content-range"), "bytes 0-1199999/1200000");
  assert.equal(first.headers.get("accept-ranges"), "bytes");

  const last = await h.call("/api/music/appreciation", { headers: { range: "bytes=1199990-" } });
  assert.equal(last.headers.get("content-range"), "bytes 1199990-1199999/1200000");
  assert.deepEqual(new Uint8Array(await last.arrayBuffer()), song.slice(1199990));

  const past = await h.call("/api/music/appreciation", { headers: { range: "bytes=5000000-" } });
  assert.equal(past.status, 416);
  assert.equal((await h.call("/api/music/not-a-song")).status, 404);
  assert.equal((await h.call("/api/music/merciful-god")).status, 404, "missing file reads as not found");
});

function metaContent(html: string, key: string): string | null {
  return new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`).exec(html)?.[1] ?? null;
}

const SENATE = { latitude: 7.5184, longitude: 4.5239 };

test("a shared place's link preview names the spot, with its note and time left", async () => {
  const h = setup();
  const { listing } = (await (await h.post("/api/listings", { ...SENATE, note: "Food dey Road 2 side, rush go" })).json()) as ListingResponse;
  h.deps.clock.now += 12 * 60_000;

  const res = await h.call(`/p/${listing.token}`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type") ?? "", /text\/html/);
  assert.ok(res.headers.get("content-security-policy")?.includes("frame-ancestors 'none'"));
  const html = await res.text();
  assert.equal(metaContent(html, "og:title"), "Plug dey at Senate Building");
  assert.equal(metaContent(html, "og:description"), "&quot;Food dey Road 2 side, rush go&quot; Gone in 48 min. Tap to see the spot on the map.");
  assert.equal(metaContent(html, "og:url"), `${TEST_ORIGIN}/p/${listing.token}`);
  assert.equal(metaContent(html, "og:image"), `${TEST_ORIGIN}/og-image.png`);
  assert.equal(metaContent(html, "og:image:width"), "1200");
  assert.match(html, /<title>Plug dey at Senate Building<\/title>/);
});

test("a shared place with a photo uses the photo as its preview", async () => {
  const h = setup();
  const upload = await startUpload(h);
  await uploadPart(h, upload.photo.url, webpBytes(5000));
  await uploadPart(h, upload.thumb.url, webpBytes(800));
  const { listing } = (await (await h.post("/api/listings", { ...LAGOS, uploadId: upload.uploadId })).json()) as ListingResponse;

  const html = await (await h.call(`/p/${listing.token}`)).text();
  assert.equal(metaContent(html, "og:image"), `${TEST_ORIGIN}/api/listings/${listing.token}/photo?size=full`);
  assert.equal(metaContent(html, "og:image:width"), null, "a photo's size isn't fixed");
  assert.equal(metaContent(html, "og:title"), "Plug dey here");
});

function putCard(h: Harness, token: string, body: Uint8Array, ip?: string) {
  return h.call(`/api/listings/${token}/card`, {
    method: "PUT",
    body,
    headers: { "content-type": "image/jpeg", origin: TEST_ORIGIN },
    ...(ip ? { ip } : {}),
  });
}

test("the person who added a pin can give it a share card, and the preview uses it", async () => {
  const h = setup();
  const { listing } = (await (await h.post("/api/listings", SENATE)).json()) as ListingResponse;
  const card = jpegBytes(40_000);

  assert.equal((await putCard(h, listing.token, card)).status, 204);
  const html = await (await h.call(`/p/${listing.token}`)).text();
  assert.equal(metaContent(html, "og:image"), `${TEST_ORIGIN}/api/listings/${listing.token}/card`);
  assert.equal(metaContent(html, "og:image:width"), "1200");

  const served = await h.call(`/api/listings/${listing.token}/card`);
  assert.equal(served.status, 200);
  assert.equal(served.headers.get("content-type"), "image/jpeg");
  assert.deepEqual(new Uint8Array(await served.arrayBuffer()), card);
});

test("only the person who added the pin, soon after, with a real image, can set its card", async () => {
  const h = setup();
  const { listing } = (await (await h.post("/api/listings", SENATE)).json()) as ListingResponse;
  assert.equal((await putCard(h, listing.token, jpegBytes(1000), "198.51.100.9")).status, 403, "someone else");
  assert.equal((await putCard(h, listing.token, new TextEncoder().encode("<svg>hi</svg>"))).status, 422, "not an image");
  assert.equal((await putCard(h, listing.token, jpegBytes(300 * 1024))).status, 413, "too big");
  assert.equal((await putCard(h, "AAAAAAAAAAAAAAAAAAAAAA", jpegBytes(1000))).status, 404, "unknown pin");
  h.deps.clock.now += 11 * 60_000;
  assert.equal((await putCard(h, listing.token, jpegBytes(1000))).status, 403, "too late");
  assert.equal((await h.call(`/api/listings/${listing.token}/card`)).status, 404, "nothing was stored");
});

test("a pin's share card is removed when the pin expires", async () => {
  const h = setup();
  const { listing } = (await (await h.post("/api/listings", SENATE)).json()) as ListingResponse;
  await putCard(h, listing.token, jpegBytes(1000));
  h.deps.clock.now = listing.expiresAt;
  await runCleanup(h.deps);
  assert.equal(await h.deps.photos.stat(`cards/${listing.token}`), null);
});

test("an ended or unknown place still opens the app with a plain preview", async () => {
  const h = setup();
  const { listing } = (await (await h.post("/api/listings", LAGOS)).json()) as ListingResponse;
  h.deps.clock.now = listing.expiresAt;
  for (const token of [listing.token, "not-a-token", "AAAAAAAAAAAAAAAAAAAAAA"]) {
    const res = await h.call(`/p/${token}`);
    assert.equal(res.status, 200);
    assert.equal(metaContent(await res.text(), "og:title"), "This rice spot don finish");
  }
});

test("a note can't break out of the share tags", async () => {
  const h = setup();
  const note = `"><script>alert(1)</script> & co`;
  const { listing } = (await (await h.post("/api/listings", { ...LAGOS, note })).json()) as ListingResponse;
  const html = await (await h.call(`/p/${listing.token}`)).text();
  assert.ok(!html.includes("<script>alert"));
  assert.equal(metaContent(html, "og:description"), "&quot;&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt; &amp; co&quot; Gone in 60 min. Tap to see the spot on the map.");
});
