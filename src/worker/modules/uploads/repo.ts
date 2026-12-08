import type { PhotoType } from "../../../shared/limits.ts";

export type UploadRow = {
  id: string;
  creator_hash: string;
  photo_type: PhotoType;
  photo_size: number;
  thumb_size: number;
  photo_key: string;
  thumb_key: string;
  created_at: number;
  expires_at: number;
};

export async function countOpenUploads(db: D1Database, creatorHash: string, now: number): Promise<number> {
  const row = await db
    .prepare("SELECT COUNT(*) AS n FROM uploads WHERE creator_hash = ?1 AND expires_at > ?2")
    .bind(creatorHash, now)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

export async function insertUpload(db: D1Database, row: UploadRow): Promise<void> {
  await db
    .prepare(
      `INSERT INTO uploads (id, creator_hash, photo_type, photo_size, thumb_size, photo_key, thumb_key, created_at, expires_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)`,
    )
    .bind(row.id, row.creator_hash, row.photo_type, row.photo_size, row.thumb_size, row.photo_key, row.thumb_key, row.created_at, row.expires_at)
    .run();
}

/** Only the visitor who started an upload can see it, and only while it is open. */
export async function findOpenUpload(db: D1Database, id: string, creatorHash: string, now: number): Promise<UploadRow | null> {
  return db
    .prepare("SELECT * FROM uploads WHERE id = ?1 AND creator_hash = ?2 AND expires_at > ?3")
    .bind(id, creatorHash, now)
    .first<UploadRow>();
}

export async function deleteUpload(db: D1Database, id: string): Promise<void> {
  await db.prepare("DELETE FROM uploads WHERE id = ?1").bind(id).run();
}
