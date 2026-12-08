import type { Context, MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { visitorHash } from "./crypto.ts";
import type { AppEnv, Limiter } from "./deps.ts";
import { AppError, errorResponse } from "./errors.ts";

const JSON_BODY_LIMIT = 2 * 1024;

/** Default headers for every API reply. Routes that may be cached set their own Cache-Control. */
export const apiHeaders: MiddlewareHandler<AppEnv> = async (c, next) => {
  await next();
  c.res.headers.set("X-Content-Type-Options", "nosniff");
  c.res.headers.set("Referrer-Policy", "no-referrer");
  c.res.headers.set("X-Frame-Options", "DENY");
  if (!c.res.headers.has("Cache-Control")) c.res.headers.set("Cache-Control", "no-store");
};

/** Who is asking, as a keyed hash of their IP. Cloudflare sets CF-Connecting-IP; clients can't. */
export const identifyVisitor: MiddlewareHandler<AppEnv> = async (c, next) => {
  const ip = c.req.header("cf-connecting-ip") ?? "local";
  c.set("visitor", await visitorHash(c.get("deps").ipHashSecret, ip));
  await next();
};

/** Writes only come from our own page. There is no CORS: other sites can't call the API. */
export const sameOriginOnly: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.req.header("origin") !== c.get("deps").appOrigin) return errorResponse(c, "origin_not_allowed");
  await next();
};

export function rateLimit(pick: (limiters: AppEnv["Variables"]["deps"]["limiters"]) => Limiter): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const { success } = await pick(c.get("deps").limiters).limit({ key: c.get("visitor") });
    if (!success) return errorResponse(c, "too_many_requests");
    await next();
  };
}

export const smallJsonBody = bodyLimit({
  maxSize: JSON_BODY_LIMIT,
  onError: (c) => errorResponse(c, "request_too_large"),
});

export async function readJsonObject(c: Context): Promise<Record<string, unknown>> {
  if (!c.req.header("content-type")?.toLowerCase().startsWith("application/json")) throw new AppError("bad_request");
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    throw new AppError("bad_request");
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) throw new AppError("bad_request");
  return body as Record<string, unknown>;
}
