/**
 * Downloads a song in pieces, one after another. On weak signal a failed piece is retried on
 * its own instead of starting the whole song again. Returns the full song once every piece is in.
 */
export const BATCH_BYTES = 512 * 1024;
const TRIES = 3;

type Fetch = typeof fetch;

async function piece(url: string, start: number, fetchFn: Fetch): Promise<{ bytes: ArrayBuffer; total: number }> {
  let lastError: unknown;
  for (let attempt = 0; attempt < TRIES; attempt++) {
    try {
      const res = await fetchFn(url, { headers: { Range: `bytes=${start}-${start + BATCH_BYTES - 1}` } });
      if (res.status !== 206 && res.status !== 200) throw new Error(`status ${res.status}`);
      const bytes = await res.arrayBuffer();
      // A server that ignores ranges sends the whole song at once.
      const total = res.status === 200 ? bytes.byteLength : Number(/\/(\d+)$/.exec(res.headers.get("content-range") ?? "")?.[1]);
      if (!Number.isFinite(total) || bytes.byteLength === 0) throw new Error("bad piece");
      return { bytes, total };
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

export async function downloadInBatches(url: string, fetchFn: Fetch = fetch): Promise<Blob> {
  const parts: ArrayBuffer[] = [];
  let received = 0;
  let total = Number.POSITIVE_INFINITY;
  while (received < total) {
    const next = await piece(url, received, fetchFn);
    total = next.total;
    parts.push(next.bytes);
    received += next.bytes.byteLength;
  }
  return new Blob(parts, { type: "audio/mpeg" });
}

const CACHE = "kaba-music-v1";

/** A finished song is kept in the browser's storage, so the next visit plays it without data. */
export async function cachedSong(url: string, fetchFn: Fetch = fetch): Promise<Blob> {
  const store = typeof caches === "undefined" ? null : await caches.open(CACHE).catch(() => null);
  const saved = await store?.match(url).catch(() => undefined);
  if (saved) return saved.blob();
  const blob = await downloadInBatches(url, fetchFn);
  await store?.put(url, new Response(blob, { headers: { "Content-Type": "audio/mpeg" } })).catch(() => undefined);
  return blob;
}
