import { Hono } from "hono";
import { TOKEN_PATTERN } from "../shared/crypto.ts";
import type { AppEnv } from "../shared/deps.ts";
import { rateLimit } from "../shared/http.ts";
import { findActive } from "../listings/repo.ts";
import { hasCard } from "./card.ts";
import { shareTags, withShareTags } from "./tags.ts";

/** Keep in step with public/_headers (the check script compares them). */
export const PAGE_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://tile.openstreetmap.org https://*.tile.openstreetmap.fr https://tile.googleapis.com; font-src 'self'; media-src 'self' blob:; connect-src 'self' https://*.r2.cloudflarestorage.com https://tile.googleapis.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'";

export const shareRoutes = new Hono<AppEnv>();

/**
 * A shared place: the normal app page, with the link preview filled in for that place.
 * The app reads the token from the address and opens the place itself.
 */
shareRoutes.get("/p/:token", rateLimit((l) => l.read), async (c) => {
  const deps = c.get("deps");
  const token = c.req.param("token");
  const listing = TOKEN_PATTERN.test(token) ? await findActive(deps.db, token, deps.now()) : null;

  const page = await deps.assets.fetch(new Request(new URL("/", c.req.url)));
  const card = listing ? await hasCard(deps, token) : false;
  const html = withShareTags(await page.text(), shareTags(deps.appOrigin, token, listing, deps.now(), card));

  c.header("Content-Type", "text/html; charset=utf-8");
  c.header("Cache-Control", "no-cache");
  c.header("Content-Security-Policy", PAGE_CSP);
  c.header("X-Frame-Options", "DENY");
  c.header("Referrer-Policy", "strict-origin-when-cross-origin");
  // Always 200: an ended place still opens the app, and link previews skip error pages.
  return c.body(html, 200);
});
