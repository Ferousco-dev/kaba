import assert from "node:assert/strict";
import { test } from "node:test";
import { BATCH_BYTES, downloadInBatches } from "./download.ts";

const SONG = new Uint8Array(BATCH_BYTES * 2 + 1000).map((_, i) => i % 251);

function server(options: { failEvery?: number; ignoreRange?: boolean } = {}) {
  const asked: string[] = [];
  let calls = 0;
  const fn = (async (_url: string, init?: RequestInit) => {
    calls++;
    if (options.failEvery && calls % options.failEvery === 0) throw new TypeError("network dropped");
    const range = new Headers(init?.headers).get("range") ?? "";
    asked.push(range);
    if (options.ignoreRange) return new Response(SONG.slice());
    const [, from, to] = /bytes=(\d+)-(\d+)/.exec(range) ?? [];
    const start = Number(from);
    const end = Math.min(Number(to), SONG.length - 1);
    return new Response(SONG.slice(start, end + 1), { status: 206, headers: { "Content-Range": `bytes ${start}-${end}/${SONG.length}` } });
  }) as typeof fetch;
  return { fn, asked };
}

test("a song downloads in 512 KB pieces and comes back whole", async () => {
  const s = server();
  const blob = await downloadInBatches("/api/music/x", s.fn);
  assert.deepEqual(s.asked, [`bytes=0-${BATCH_BYTES - 1}`, `bytes=${BATCH_BYTES}-${BATCH_BYTES * 2 - 1}`, `bytes=${BATCH_BYTES * 2}-${BATCH_BYTES * 3 - 1}`]);
  assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), SONG);
  assert.equal(blob.type, "audio/mpeg");
});

test("a dropped piece is retried on its own", async () => {
  const s = server({ failEvery: 2 });
  const blob = await downloadInBatches("/api/music/x", s.fn);
  assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), SONG);
  assert.equal(s.asked.length, 3, "each piece arrives once");
});

test("a server that ignores ranges still works", async () => {
  const s = server({ ignoreRange: true });
  const blob = await downloadInBatches("/api/music/x", s.fn);
  assert.equal(blob.size, SONG.length);
  assert.equal(s.asked.length, 1);
});

test("it gives up after three failed tries on one piece", async () => {
  const s = server({ failEvery: 1 });
  await assert.rejects(downloadInBatches("/api/music/x", s.fn));
});
