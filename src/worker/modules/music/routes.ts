import { Hono } from "hono";
import { TRACKS } from "../../../shared/music.ts";
import type { AppEnv } from "../shared/deps.ts";
import { AppError } from "../shared/errors.ts";
import { rateLimit } from "../shared/http.ts";

/**
 * Songs stream in pieces of at most 512 KB. The audio player asks for the next piece as it plays,
 * so a 6 MB song starts after the first piece instead of after the whole file.
 */
export const MUSIC_CHUNK_BYTES = 512 * 1024;
const WEEK_SECONDS = 7 * 24 * 60 * 60;
const RANGE = /^bytes=(\d+)-(\d*)$/;

export const musicRoutes = new Hono<AppEnv>();

musicRoutes.get("/music/:id", rateLimit((l) => l.photo), async (c) => {
  const track = TRACKS.find((t) => t.id === c.req.param("id"));
  if (!track) throw new AppError("not_found");

  const photos = c.get("deps").photos;
  const key = `music/${track.file}`;
  const info = await photos.stat(key);
  if (!info) throw new AppError("not_found");

  const common = {
    "Accept-Ranges": "bytes",
    "Content-Type": "audio/mpeg",
    "Cache-Control": `public, max-age=${WEEK_SECONDS}`,
    ETag: info.etag,
  };

  const match = RANGE.exec(c.req.header("range") ?? "");
  const start = match ? Number(match[1]) : 0;
  if (start >= info.size) {
    return c.body(null, 416, { ...common, "Content-Range": `bytes */${info.size}` });
  }
  const askedEnd = match?.[2] ? Number(match[2]) : Number.POSITIVE_INFINITY;
  const end = Math.min(askedEnd, start + MUSIC_CHUNK_BYTES - 1, info.size - 1);
  if (end < start) throw new AppError("bad_request");

  const part = await photos.openRange(key, start, end - start + 1);
  if (!part) throw new AppError("not_found");
  return c.body(part.body, 206, {
    ...common,
    "Content-Range": `bytes ${start}-${end}/${info.size}`,
    "Content-Length": String(end - start + 1),
  });
});
