import type { PhotoType } from "../../../shared/limits.ts";
import { presignUrl } from "./presign.ts";

/** The photo storage the rest of the app talks to. R2 in production, a map in tests. */
export interface PhotoStore {
  size(key: string): Promise<number | null>;
  readStart(key: string, length: number): Promise<Uint8Array | null>;
  open(key: string): Promise<{ body: ReadableStream; size: number; etag: string } | null>;
  /** Part of a file, for streaming long media in pieces. */
  openRange(key: string, offset: number, length: number): Promise<{ body: ReadableStream; size: number; etag: string } | null>;
  stat(key: string): Promise<{ size: number; etag: string } | null>;
  put(key: string, body: ReadableStream | ArrayBuffer, contentType: string): Promise<void>;
  /** Removing a key that is already gone is not an error, so cleanup can safely run twice. */
  remove(keys: string[]): Promise<void>;
}

export type UploadPart = "photo" | "thumb";

export type SignPutInput = {
  uploadId: string;
  part: UploadPart;
  key: string;
  contentType: PhotoType;
  size: number;
  now: number;
};

/** Makes the short-lived link the browser uploads one photo to. */
export interface UploadSigner {
  signPut(input: SignPutInput): Promise<{ url: string; headers: Record<string, string> }>;
}

export const UPLOAD_LINK_SECONDS = 120;
const R2_DELETE_BATCH = 1000;

export function r2PhotoStore(bucket: R2Bucket): PhotoStore {
  return {
    async size(key) {
      const head = await bucket.head(key);
      return head ? head.size : null;
    },
    async readStart(key, length) {
      const object = await bucket.get(key, { range: { offset: 0, length } });
      if (!object) return null;
      return new Uint8Array(await object.arrayBuffer());
    },
    async open(key) {
      const object = await bucket.get(key);
      if (!object) return null;
      return { body: object.body, size: object.size, etag: object.httpEtag };
    },
    async openRange(key, offset, length) {
      const object = await bucket.get(key, { range: { offset, length } });
      if (!object) return null;
      return { body: object.body, size: object.size, etag: object.httpEtag };
    },
    async stat(key) {
      const head = await bucket.head(key);
      return head ? { size: head.size, etag: head.httpEtag } : null;
    },
    async put(key, body, contentType) {
      await bucket.put(key, body, { httpMetadata: { contentType } });
    },
    async remove(keys) {
      for (let i = 0; i < keys.length; i += R2_DELETE_BATCH) {
        await bucket.delete(keys.slice(i, i + R2_DELETE_BATCH));
      }
    },
  };
}

export type R2Credentials = { accountId: string; bucketName: string; accessKeyId: string; secretAccessKey: string };

/**
 * Signs the content type and exact byte length, so the link only accepts the file the server
 * agreed to: a bigger or different file fails R2's signature check.
 */
export function r2UploadSigner(credentials: R2Credentials): UploadSigner {
  return {
    async signPut({ key, contentType, size, now }) {
      const headers = { "content-type": contentType, "content-length": String(size) };
      const url = await presignUrl({
        method: "PUT",
        host: `${credentials.accountId}.r2.cloudflarestorage.com`,
        path: `/${credentials.bucketName}/${key}`,
        region: "auto",
        service: "s3",
        accessKeyId: credentials.accessKeyId,
        secretAccessKey: credentials.secretAccessKey,
        date: new Date(now),
        expiresSeconds: UPLOAD_LINK_SECONDS,
        headers,
      });
      return { url, headers: { "Content-Type": contentType } };
    },
  };
}

/** Local development only: uploads go through the local Worker (see the dev-uploads route). */
export function localUploadSigner(): UploadSigner {
  return {
    async signPut({ uploadId, part, contentType }) {
      return { url: `/api/dev-uploads/${uploadId}/${part}`, headers: { "Content-Type": contentType } };
    },
  };
}
