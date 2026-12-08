import type { PhotoStore, UploadSigner } from "../storage/store.ts";

export type Assets = { fetch(request: Request): Promise<Response> };

export type Limiter = { limit(options: { key: string }): Promise<{ success: boolean }> };

/** Everything a request or job needs from the outside world, passed in so tests can fake it. */
export type AppDeps = {
  db: D1Database;
  photos: PhotoStore;
  signer: UploadSigner;
  now: () => number;
  limiters: { create: Limiter; read: Limiter; photo: Limiter };
  appOrigin: string;
  ipHashSecret: string;
  localUploads: boolean;
  /** The built site, to serve index.html with share tags filled in. */
  assets: Assets;
};

export type AppEnv = { Variables: { deps: AppDeps; visitor: string } };
