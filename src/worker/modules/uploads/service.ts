import type { StartUploadResponse } from "../../../shared/api.ts";
import { isPhotoType, PHOTO_MAX_BYTES, THUMB_MAX_BYTES } from "../../../shared/limits.ts";
import { randomToken } from "../shared/crypto.ts";
import type { AppDeps } from "../shared/deps.ts";
import { AppError } from "../shared/errors.ts";
import { countOpenUploads, insertUpload } from "./repo.ts";

/** Time from asking for upload links to publishing the listing. */
export const UPLOAD_WINDOW_MS = 5 * 60 * 1000;
export const MAX_OPEN_UPLOADS = 3;

export type StartUploadInput = { photoType: unknown; photoSize: unknown; thumbSize: unknown };

function byteSize(value: unknown, max: number): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) throw new AppError("bad_request");
  if (value > max) throw new AppError("photo_too_large");
  return value;
}

export function photoKeys(uploadId: string): { photo: string; thumb: string } {
  return { photo: `photos/${uploadId}/full`, thumb: `photos/${uploadId}/thumb` };
}

export async function startUpload(deps: AppDeps, visitor: string, input: StartUploadInput): Promise<StartUploadResponse> {
  if (!isPhotoType(input.photoType)) throw new AppError("photo_unreadable");
  const photoSize = byteSize(input.photoSize, PHOTO_MAX_BYTES);
  const thumbSize = byteSize(input.thumbSize, THUMB_MAX_BYTES);
  const now = deps.now();

  if ((await countOpenUploads(deps.db, visitor, now)) >= MAX_OPEN_UPLOADS) throw new AppError("too_many_requests");

  const id = randomToken();
  const keys = photoKeys(id);
  const expiresAt = now + UPLOAD_WINDOW_MS;
  await insertUpload(deps.db, {
    id,
    creator_hash: visitor,
    photo_type: input.photoType,
    photo_size: photoSize,
    thumb_size: thumbSize,
    photo_key: keys.photo,
    thumb_key: keys.thumb,
    created_at: now,
    expires_at: expiresAt,
  });

  const [photo, thumb] = await Promise.all([
    deps.signer.signPut({ uploadId: id, part: "photo", key: keys.photo, contentType: input.photoType, size: photoSize, now }),
    deps.signer.signPut({ uploadId: id, part: "thumb", key: keys.thumb, contentType: input.photoType, size: thumbSize, now }),
  ]);

  return {
    ok: true,
    uploadId: id,
    expiresAt,
    photo: { method: "PUT", ...photo },
    thumb: { method: "PUT", ...thumb },
  };
}
