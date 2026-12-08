import { Hono } from "hono";
import type { AreaResponse, ListingResponse } from "../../../shared/api.ts";
import { PHOTO_SIZES, type PhotoSize } from "../../../shared/limits.ts";
import { parseArea, parseLocation } from "../locations/coordinates.ts";
import { sha256Hex } from "../shared/crypto.ts";
import type { AppEnv } from "../shared/deps.ts";
import { AppError } from "../shared/errors.ts";
import { rateLimit, readJsonObject, sameOriginOnly, smallJsonBody } from "../shared/http.ts";
import { createListing, getListing, getPhoto, listingsInArea } from "./service.ts";

export const listingRoutes = new Hono<AppEnv>();

listingRoutes.post("/listings", sameOriginOnly, rateLimit((l) => l.create), smallJsonBody, async (c) => {
  const body = await readJsonObject(c);
  const location = parseLocation(body.latitude, body.longitude);
  const listing = await createListing(c.get("deps"), c.get("visitor"), { location, note: body.note, uploadId: body.uploadId });
  return c.json({ ok: true, listing } satisfies ListingResponse, 201);
});

/**
 * Polled by the map. Never cached as fresh: the browser revalidates every time and gets a 304
 * when nothing changed, so an expired pin can't come back from a cache.
 */
listingRoutes.get("/listings", rateLimit((l) => l.read), async (c) => {
  const area = parseArea(c.req.query("bbox"));
  const body: AreaResponse = { ok: true, ...(await listingsInArea(c.get("deps"), area)) };
  const json = JSON.stringify(body);
  const etag = `"${(await sha256Hex(json)).slice(0, 32)}"`;

  c.header("Cache-Control", "private, no-cache");
  c.header("ETag", etag);
  if (c.req.header("if-none-match") === etag) return c.body(null, 304);
  return c.body(json, 200, { "Content-Type": "application/json; charset=utf-8" });
});

listingRoutes.get("/listings/:token", rateLimit((l) => l.read), async (c) => {
  const listing = await getListing(c.get("deps"), c.req.param("token"));
  return c.json({ ok: true, listing } satisfies ListingResponse);
});

listingRoutes.get("/listings/:token/photo", rateLimit((l) => l.photo), async (c) => {
  const size = c.req.query("size") ?? "thumb";
  if (!(PHOTO_SIZES as readonly string[]).includes(size)) throw new AppError("bad_request");
  const photo = await getPhoto(c.get("deps"), c.req.param("token"), size as PhotoSize);

  c.header("Cache-Control", photo.maxAgeSeconds > 0 ? `public, max-age=${photo.maxAgeSeconds}` : "no-store");
  c.header("ETag", photo.etag);
  c.header("Content-Type", photo.contentType);
  c.header("Content-Length", String(photo.size));
  c.header("Content-Disposition", "inline");
  c.header("Cross-Origin-Resource-Policy", "same-origin");
  return c.body(photo.body, 200);
});
