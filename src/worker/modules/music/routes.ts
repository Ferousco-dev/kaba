import { Hono } from "hono";
import { TRACKS } from "../../../shared/music.ts";
import type { AppEnv } from "../shared/deps.ts";
import { AppError } from "../shared/errors.ts";
import { rateLimit } from "../shared/http.ts";

/**
 * The site downloads each song in 512 KB pieces with range requests, then plays it from memory
 * (src/web/music/download.ts). A request without a range gets the whole song. Phones keep
 * songs for a week, so a second visit costs no data.
 */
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
  if (!match) {
    const whole = await photos.open(key);
    if (!whole) throw new AppError("not_found");
    return c.body(whole.body, 200, { ...common, "Content-Length": String(whole.size) });
  }
  const start = Number(match[1]);
  if (start >= info.size) {
    return c.body(null, 416, { ...common, "Content-Range": `bytes */${info.size}` });
  }
  const askedEnd = match[2] ? Number(match[2]) : Number.POSITIVE_INFINITY;
  const end = Math.min(askedEnd, info.size - 1);
  if (end < start) throw new AppError("bad_request");

  const part = await photos.openRange(key, start, end - start + 1);
  if (!part) throw new AppError("not_found");
  return c.body(part.body, 206, {
    ...common,
    "Content-Range": `bytes ${start}-${end}/${info.size}`,
    "Content-Length": String(end - start + 1),
  });
});
