import type { PublicListing } from "../../../shared/api.ts";
import { AREA_RESULT_LIMIT, LISTING_LIFETIME_MS, type PhotoSize } from "../../../shared/limits.ts";
import type { Area, Location } from "../locations/coordinates.ts";
import { randomToken, TOKEN_PATTERN } from "../shared/crypto.ts";
import type { AppDeps } from "../shared/deps.ts";
import { AppError } from "../shared/errors.ts";
import { logEvent } from "../shared/log.ts";
import { SNIFF_BYTES, sniffPhotoType } from "../storage/sniff.ts";
import { deleteUpload, findOpenUpload, type UploadRow } from "../uploads/repo.ts";
import { parseNote } from "./note.ts";
import { countActiveForVisitor, findActive, findActiveInArea, findActivePhotos, publishWithoutPhoto, publishWithUpload } from "./repo.ts";

export const MAX_LISTINGS_PER_VISITOR = 25;
export const MAX_ACTIVE_LISTINGS = 20_000;
const PHOTO_CACHE_MAX_SECONDS = 600;

async function photosMatch(deps: AppDeps, upload: UploadRow): Promise<"ok" | "missing" | "wrong"> {
  const [photoSize, thumbSize, photoStart, thumbStart] = await Promise.all([
    deps.photos.size(upload.photo_key),
    deps.photos.size(upload.thumb_key),
    deps.photos.readStart(upload.photo_key, SNIFF_BYTES),
    deps.photos.readStart(upload.thumb_key, SNIFF_BYTES),
  ]);
  if (photoSize === null || thumbSize === null || !photoStart || !thumbStart) return "missing";
  if (photoSize !== upload.photo_size || thumbSize !== upload.thumb_size) return "wrong";
  if (sniffPhotoType(photoStart) !== upload.photo_type || sniffPhotoType(thumbStart) !== upload.photo_type) return "wrong";
  return "ok";
}

export type CreateListingInput = { location: Location; note: unknown; uploadId: unknown };

async function photoUpload(deps: AppDeps, visitor: string, uploadId: unknown, now: number): Promise<UploadRow | null> {
  if (uploadId === undefined || uploadId === null) return null;
  if (typeof uploadId !== "string" || !TOKEN_PATTERN.test(uploadId)) throw new AppError("bad_request");

  const upload = await findOpenUpload(deps.db, uploadId, visitor, now);
  if (!upload) throw new AppError("upload_missing");

  const check = await photosMatch(deps, upload);
  if (check === "missing") throw new AppError("upload_missing");
  if (check === "wrong") {
    await deps.photos.remove([upload.photo_key, upload.thumb_key]);
    await deleteUpload(deps.db, upload.id);
    logEvent("listings", "photo rejected", { reason: "content_mismatch" }, "warn");
    throw new AppError("photo_unreadable");
  }
  return upload;
}

/** Only the location is required. The note and the photo are optional. */
export async function createListing(deps: AppDeps, visitor: string, input: CreateListingInput): Promise<PublicListing> {
  const note = parseNote(input.note);
  const now = deps.now();
  const upload = await photoUpload(deps, visitor, input.uploadId, now);

  const token = randomToken();
  const expiresAt = now + LISTING_LIFETIME_MS;
  const publish = {
    token,
    creatorHash: visitor,
    latitude: input.location.latitude,
    longitude: input.location.longitude,
    note,
    now,
    expiresAt,
    maxPerVisitor: MAX_LISTINGS_PER_VISITOR,
    maxActive: MAX_ACTIVE_LISTINGS,
  };
  const published = upload ? await publishWithUpload(deps.db, { ...publish, uploadId: upload.id }) : await publishWithoutPhoto(deps.db, publish);

  if (!published) {
    if (upload && !(await findOpenUpload(deps.db, upload.id, visitor, now))) throw new AppError("upload_missing");
    if ((await countActiveForVisitor(deps.db, visitor, now)) >= MAX_LISTINGS_PER_VISITOR) throw new AppError("posting_limit");
    logEvent("listings", "active listing cap reached", {}, "warn");
    throw new AppError("busy");
  }

  return { token, latitude: publish.latitude, longitude: publish.longitude, note, hasPhoto: upload !== null, createdAt: now, expiresAt };
}

export async function listingsInArea(deps: AppDeps, area: Area): Promise<{ listings: PublicListing[]; truncated: boolean }> {
  const rows = await findActiveInArea(deps.db, area, deps.now(), AREA_RESULT_LIMIT + 1);
  return { listings: rows.slice(0, AREA_RESULT_LIMIT), truncated: rows.length > AREA_RESULT_LIMIT };
}

export async function getListing(deps: AppDeps, token: string): Promise<PublicListing> {
  if (!TOKEN_PATTERN.test(token)) throw new AppError("not_found");
  const listing = await findActive(deps.db, token, deps.now());
  if (!listing) throw new AppError("not_found");
  return listing;
}

export type PhotoFile = { body: ReadableStream; size: number; etag: string; contentType: string; maxAgeSeconds: number };

export async function getPhoto(deps: AppDeps, token: string, size: PhotoSize): Promise<PhotoFile> {
  if (!TOKEN_PATTERN.test(token)) throw new AppError("not_found");
  const now = deps.now();
  const row = await findActivePhotos(deps.db, token, now);
  if (!row) throw new AppError("not_found");

  const file = await deps.photos.open(size === "thumb" ? row.thumb_key : row.photo_key);
  if (!file) throw new AppError("not_found");

  // A cached copy must never outlive the listing.
  const secondsLeft = Math.floor((row.expires_at - now) / 1000);
  return { ...file, contentType: row.photo_type, maxAgeSeconds: Math.max(0, Math.min(secondsLeft, PHOTO_CACHE_MAX_SECONDS)) };
}
