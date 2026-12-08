import { createApp } from "./app.ts";
import { runCleanup } from "./modules/expiration/cleanup.ts";
import type { AppDeps } from "./modules/shared/deps.ts";
import { AppError } from "./modules/shared/errors.ts";
import { logError, runWithRequestId } from "./modules/shared/log.ts";
import { localUploadSigner, r2PhotoStore, r2UploadSigner, type UploadSigner } from "./modules/storage/store.ts";

/** Secrets are set with `wrangler secret put` (or .dev.vars locally), so they aren't in wrangler.jsonc. */
type Secrets = {
  IP_HASH_SECRET?: string;
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
  DEV_LOCAL_UPLOADS?: string;
};

type WorkerEnv = Env & Secrets;

const MIN_SECRET_LENGTH = 32;

const notConfigured: UploadSigner = {
  async signPut() {
    throw new AppError("not_configured");
  },
};

function isLocalOrigin(origin: string): boolean {
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

function buildDeps(env: WorkerEnv): AppDeps {
  const secret = env.IP_HASH_SECRET ?? "";
  if (secret.length < MIN_SECRET_LENGTH) {
    logError("config", "IP_HASH_SECRET is missing or too short");
    throw new AppError("not_configured");
  }

  // Never honoured on a real domain, even if someone sets it by mistake.
  const localUploads = env.DEV_LOCAL_UPLOADS === "true" && isLocalOrigin(env.APP_ORIGIN);
  const hasR2Keys = Boolean(env.R2_ACCOUNT_ID && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY);
  const signer = localUploads
    ? localUploadSigner()
    : hasR2Keys
      ? r2UploadSigner({
          accountId: env.R2_ACCOUNT_ID,
          bucketName: env.R2_BUCKET_NAME,
          accessKeyId: env.R2_ACCESS_KEY_ID ?? "",
          secretAccessKey: env.R2_SECRET_ACCESS_KEY ?? "",
        })
      : notConfigured;

  return {
    db: env.DB,
    photos: r2PhotoStore(env.PHOTOS),
    signer,
    now: () => Date.now(),
    limiters: { create: env.CREATE_LIMITER, read: env.READ_LIMITER, photo: env.PHOTO_LIMITER },
    appOrigin: env.APP_ORIGIN,
    ipHashSecret: secret,
    localUploads,
    assets: env.ASSETS,
  };
}

const app = createApp((bindings) => buildDeps(bindings as WorkerEnv));

export default {
  fetch(request, env, ctx) {
    return app.fetch(request, env, ctx);
  },

  scheduled(_controller, env, ctx) {
    ctx.waitUntil(
      runWithRequestId(undefined, async () => {
        try {
          await runCleanup(buildDeps(env));
        } catch (err) {
          logError("expiration", "cleanup could not start", err);
        }
      }),
    );
  },
} satisfies ExportedHandler<WorkerEnv>;
