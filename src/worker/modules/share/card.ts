import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { CARD_MAX_BYTES, CARD_WINDOW_MS } from "../../../shared/limits.ts";
import { findActiveCreator } from "../listings/repo.ts";
import { TOKEN_PATTERN } from "../shared/crypto.ts";
import type { AppDeps, AppEnv } from "../shared/deps.ts";
import { AppError } from "../shared/errors.ts";
import { rateLimit, sameOriginOnly } from "../shared/http.ts";
import { sniffPhotoType } from "../storage/sniff.ts";

/**
 * A pin's share card: the picture WhatsApp and others show for its link. The phone that added
 * the pin draws it and sends it here once; the server only checks and stores it, so making
 * cards costs the server almost nothing. Cleanup removes it with the pin.
 */
export function cardKey(token: string): string {
  return `cards/${token}`;
}

export async function hasCard(deps: AppDeps, token: string): Promise<boolean> {
  return (await deps.photos.stat(cardKey(token))) !== null;
}

export const cardRoutes = new Hono<AppEnv>();

cardRoutes.put(
  "/listings/:token/card",
  sameOriginOnly,
  rateLimit((l) => l.create),
  bodyLimit({ maxSize: CARD_MAX_BYTES, onError: () => { throw new AppError("request_too_large"); } }),
  async (c) => {
    const deps = c.get("deps");
    const token = c.req.param("token");
    if (!TOKEN_PATTERN.test(token)) throw new AppError("not_found");
    const now = deps.now();
    const row = await findActiveCreator(deps.db, token, now);
    if (!row) throw new AppError("not_found");
    if (row.creator_hash !== c.get("visitor") || now - row.created_at > CARD_WINDOW_MS) throw new AppError("not_yours");

    const bytes = new Uint8Array(await c.req.arrayBuffer());
    const type = sniffPhotoType(bytes);
    if (!type || bytes.byteLength === 0) throw new AppError("photo_unreadable");
    await deps.photos.put(cardKey(token), bytes.buffer as ArrayBuffer, type);
    return c.body(null, 204);
  },
);

cardRoutes.get("/listings/:token/card", rateLimit((l) => l.photo), async (c) => {
  const deps = c.get("deps");
  const token = c.req.param("token");
  if (!TOKEN_PATTERN.test(token)) throw new AppError("not_found");
  const now = deps.now();
  const row = await findActiveCreator(deps.db, token, now);
  if (!row) throw new AppError("not_found");
  const file = await deps.photos.open(cardKey(token));
  if (!file) throw new AppError("not_found");

  // Link previews fetch this once; a copy must never outlive the pin.
  const secondsLeft = Math.max(0, Math.floor((row.expires_at - now) / 1000));
  const bytes = new Uint8Array(await new Response(file.body).arrayBuffer());
  c.header("Cache-Control", `public, max-age=${Math.min(secondsLeft, 600)}`);
  c.header("Content-Type", sniffPhotoType(bytes) ?? "image/jpeg");
  c.header("Content-Length", String(bytes.byteLength));
  c.header("ETag", file.etag);
  return c.body(bytes, 200);
});
