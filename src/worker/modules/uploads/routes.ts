import { Hono } from "hono";
import type { AppEnv } from "../shared/deps.ts";
import { AppError, errorResponse } from "../shared/errors.ts";
import { rateLimit, readJsonObject, sameOriginOnly, smallJsonBody } from "../shared/http.ts";
import { findOpenUpload } from "./repo.ts";
import { startUpload } from "./service.ts";

export const uploadRoutes = new Hono<AppEnv>();

uploadRoutes.post("/uploads", sameOriginOnly, rateLimit((l) => l.create), smallJsonBody, async (c) => {
  const body = await readJsonObject(c);
  const result = await startUpload(c.get("deps"), c.get("visitor"), {
    photoType: body.photoType,
    photoSize: body.photoSize,
    thumbSize: body.thumbSize,
  });
  return c.json(result, 201);
});

/**
 * Local development only, because R2 upload links need real R2 keys. Off unless
 * DEV_LOCAL_UPLOADS is set, which `npm run check` refuses in wrangler.jsonc.
 */
uploadRoutes.put("/dev-uploads/:id/:part", sameOriginOnly, async (c) => {
  const deps = c.get("deps");
  if (!deps.localUploads) return errorResponse(c, "not_found");

  const part = c.req.param("part");
  if (part !== "photo" && part !== "thumb") throw new AppError("bad_request");
  const upload = await findOpenUpload(deps.db, c.req.param("id"), c.get("visitor"), deps.now());
  if (!upload) throw new AppError("upload_missing");

  const expected = part === "photo" ? upload.photo_size : upload.thumb_size;
  if (c.req.header("content-type") !== upload.photo_type) throw new AppError("photo_unreadable");
  if (Number(c.req.header("content-length")) !== expected) throw new AppError("photo_unreadable");

  const body = await c.req.arrayBuffer();
  if (body.byteLength !== expected) throw new AppError("photo_unreadable");
  await deps.photos.put(part === "photo" ? upload.photo_key : upload.thumb_key, body, upload.photo_type);
  return c.body(null, 200);
});
