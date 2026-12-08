import type { PublicListing } from "../../../shared/api.ts";
import type { PhotoType } from "../../../shared/limits.ts";
import type { Area } from "../locations/coordinates.ts";

/**
 * Every read here filters on `expires_at > now`. The cleanup job only tidies up; expiry is
 * enforced by these queries (`npm run check` fails on a listings read without it).
 */

const PUBLIC_COLUMNS =
  "share_token AS token, latitude, longitude, note, photo_key IS NOT NULL AS hasPhoto, created_at AS createdAt, expires_at AS expiresAt";

type PublicRow = Omit<PublicListing, "hasPhoto"> & { hasPhoto: number };

function toPublic(row: PublicRow): PublicListing {
  return { ...row, hasPhoto: row.hasPhoto === 1 };
}

/** The caps are checked inside the insert so two requests at once can't both slip under them. */
const UNDER_CAPS = `(SELECT COUNT(*) FROM listings WHERE creator_hash = ?6 AND expires_at > ?4) < ?7
  AND (SELECT COUNT(*) FROM listings WHERE expires_at > ?4) < ?8`;

export type PublishInput = {
  token: string;
  creatorHash: string;
  latitude: number;
  longitude: number;
  note: string | null;
  now: number;
  expiresAt: number;
  maxPerVisitor: number;
  maxActive: number;
};

function capsParams(input: PublishInput) {
  return [input.token, input.latitude, input.longitude, input.now, input.expiresAt, input.creatorHash, input.maxPerVisitor, input.maxActive, input.note] as const;
}

export async function publishWithoutPhoto(db: D1Database, input: PublishInput): Promise<boolean> {
  const result = await db
    .prepare(
      `INSERT INTO listings (share_token, latitude, longitude, note, creator_hash, created_at, expires_at)
       SELECT ?1, ?2, ?3, ?9, ?6, ?4, ?5
       WHERE ${UNDER_CAPS}`,
    )
    .bind(...capsParams(input))
    .run();
  return (result.meta.changes ?? 0) === 1;
}

/**
 * Turns an open upload into a listing in one transaction. The upload row is removed only if the
 * listing really exists, so its photos are never orphaned or deleted from under a listing.
 */
export async function publishWithUpload(db: D1Database, input: PublishInput & { uploadId: string }): Promise<boolean> {
  const [inserted] = await db.batch([
    db
      .prepare(
        `INSERT INTO listings (share_token, latitude, longitude, note, photo_type, photo_key, thumb_key, creator_hash, created_at, expires_at)
         SELECT ?1, ?2, ?3, ?9, photo_type, photo_key, thumb_key, creator_hash, ?4, ?5
         FROM uploads
         WHERE id = ?10 AND creator_hash = ?6 AND expires_at > ?4 AND ${UNDER_CAPS}`,
      )
      .bind(...capsParams(input), input.uploadId),
    db
      .prepare("DELETE FROM uploads WHERE id = ?1 AND EXISTS (SELECT 1 FROM listings WHERE share_token = ?2 AND expires_at > ?3)")
      .bind(input.uploadId, input.token, input.now),
  ]);
  return (inserted?.meta.changes ?? 0) === 1;
}

export async function countActiveForVisitor(db: D1Database, creatorHash: string, now: number): Promise<number> {
  const row = await db
    .prepare("SELECT COUNT(*) AS n FROM listings WHERE creator_hash = ?1 AND expires_at > ?2")
    .bind(creatorHash, now)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

export async function findActive(db: D1Database, token: string, now: number): Promise<PublicListing | null> {
  const row = await db
    .prepare(`SELECT ${PUBLIC_COLUMNS} FROM listings WHERE share_token = ?1 AND expires_at > ?2`)
    .bind(token, now)
    .first<PublicRow>();
  return row ? toPublic(row) : null;
}

export type PhotoRow = { photo_key: string; thumb_key: string; photo_type: PhotoType; expires_at: number };

export async function findActivePhotos(db: D1Database, token: string, now: number): Promise<PhotoRow | null> {
  return db
    .prepare(
      "SELECT photo_key, thumb_key, photo_type, expires_at FROM listings WHERE share_token = ?1 AND expires_at > ?2 AND photo_key IS NOT NULL",
    )
    .bind(token, now)
    .first<PhotoRow>();
}

export async function findActiveInArea(db: D1Database, area: Area, now: number, limit: number): Promise<PublicListing[]> {
  const crossesDateLine = area.west > area.east;
  const longitude = crossesDateLine ? "(longitude >= ?4 OR longitude <= ?5)" : "longitude BETWEEN ?4 AND ?5";
  const { results } = await db
    .prepare(
      `SELECT ${PUBLIC_COLUMNS} FROM listings
       WHERE expires_at > ?1 AND latitude BETWEEN ?2 AND ?3 AND ${longitude}
       ORDER BY created_at DESC LIMIT ?6`,
    )
    .bind(now, area.south, area.north, area.west, area.east, limit)
    .all<PublicRow>();
  return results.map(toPublic);
}

export type CreatorRow = { creator_hash: string; created_at: number; expires_at: number };

/** Who added an active listing and when, to check a share card upload. */
export async function findActiveCreator(db: D1Database, token: string, now: number): Promise<CreatorRow | null> {
  return db
    .prepare("SELECT creator_hash, created_at, expires_at FROM listings WHERE share_token = ?1 AND expires_at > ?2")
    .bind(token, now)
    .first<CreatorRow>();
}
