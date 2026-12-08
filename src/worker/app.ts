import { Hono } from "hono";
import { routePath } from "hono/route";
import { listingRoutes } from "./modules/listings/routes.ts";
import type { AppDeps, AppEnv } from "./modules/shared/deps.ts";
import { AppError, errorResponse } from "./modules/shared/errors.ts";
import { apiHeaders, identifyVisitor } from "./modules/shared/http.ts";
import { logError, runWithRequestId } from "./modules/shared/log.ts";
import { musicRoutes } from "./modules/music/routes.ts";
import { cardRoutes } from "./modules/share/card.ts";
import { shareRoutes } from "./modules/share/routes.ts";
import { uploadRoutes } from "./modules/uploads/routes.ts";

/**
 * The API lives under /api, and shared places under /p. The Worker only sees those
 * (wrangler.jsonc `run_worker_first`); everything else is a static file served by Cloudflare.
 */
export function createApp(getDeps: (bindings: unknown) => AppDeps) {
  const app = new Hono<AppEnv>();

  app.use("*", async (c, next) =>
    runWithRequestId(c.req.header("x-request-id"), async (id) => {
      c.set("deps", getDeps(c.env));
      await next();
      c.res.headers.set("X-Request-Id", id);
    }),
  );
  app.use("*", apiHeaders);
  app.use("*", identifyVisitor);

  app.route("/api", uploadRoutes);
  app.route("/api", listingRoutes);
  app.route("/api", musicRoutes);
  app.route("/api", cardRoutes);
  app.route("/", shareRoutes);

  app.notFound((c) => errorResponse(c, "not_found"));
  app.onError((err, c) => {
    if (err instanceof AppError) return errorResponse(c, err.code);
    logError("api", "unhandled error", err, { method: c.req.method, path: routePath(c) });
    return errorResponse(c, "server_error");
  });

  return app;
}
