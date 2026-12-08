import type { AppDeps } from "../shared/deps.ts";
import { logError, logEvent } from "../shared/log.ts";

/**
 * Runs every minute. It removes photos first and rows second: if removing a photo fails, the row
 * stays and the next run tries again. Removing a photo that is already gone is fine, so a run
 * that is retried or overlaps another does no harm.
 *
 * Expiry itself is enforced by every read (see listings/repo.ts), not by this job.
 */

const BATCH = 50;
const MAX_BATCHES = 20;

/**
 * Uploads are only tidied a while after they close. Publishing checks the upload is still open
 * inside its insert, so by then no publish can still be using its photos.
 */
export const UPLOAD_GRACE_MS = 2 * 60 * 1000;

type Expired = { id: string | number; photo_key: string | null; thumb_key: string | null; card_key: string | null };

type Target = {
  name: "listings" | "uploads";
  select: string;
  remove: (ids: Array<string | number>) => string;
  cutoff: (now: number) => number;
};

const TARGETS: Target[] = [
  {
    name: "listings",
    select: "SELECT id, photo_key, thumb_key, 'cards/' || share_token AS card_key FROM listings WHERE expires_at <= ?1 ORDER BY expires_at LIMIT ?2",
    remove: (ids) => `DELETE FROM listings WHERE expires_at <= ?1 AND id IN (${ids.map((_, i) => `?${i + 2}`).join(", ")})`,
    cutoff: (now) => now,
  },
  {
    name: "uploads",
    select: "SELECT id, photo_key, thumb_key, NULL AS card_key FROM uploads WHERE expires_at <= ?1 ORDER BY expires_at LIMIT ?2",
    remove: (ids) => `DELETE FROM uploads WHERE expires_at <= ?1 AND id IN (${ids.map((_, i) => `?${i + 2}`).join(", ")})`,
    cutoff: (now) => now - UPLOAD_GRACE_MS,
  },
];

export type CleanupResult = { listings: number; uploads: number; failed: boolean };

async function sweep(deps: AppDeps, target: Target, cutoff: number): Promise<{ removed: number; failed: boolean }> {
  let removed = 0;
  for (let batch = 0; batch < MAX_BATCHES; batch++) {
    const { results } = await deps.db.prepare(target.select).bind(cutoff, BATCH).all<Expired>();
    if (results.length === 0) break;

    try {
      const keys = results.flatMap((row) => [row.photo_key, row.thumb_key, row.card_key]).filter((key): key is string => key !== null);
      if (keys.length > 0) await deps.photos.remove(keys);
    } catch (err) {
      logError("expiration", `could not remove ${target.name} photos`, err, { count: results.length });
      return { removed, failed: true };
    }

    const ids = results.map((row) => row.id);
    const outcome = await deps.db.prepare(target.remove(ids)).bind(cutoff, ...ids).run();
    removed += outcome.meta.changes ?? 0;
    if (results.length < BATCH) break;
  }
  return { removed, failed: false };
}

export async function runCleanup(deps: AppDeps): Promise<CleanupResult> {
  const now = deps.now();
  const result: CleanupResult = { listings: 0, uploads: 0, failed: false };
  for (const target of TARGETS) {
    try {
      const { removed, failed } = await sweep(deps, target, target.cutoff(now));
      result[target.name] = removed;
      result.failed ||= failed;
    } catch (err) {
      logError("expiration", `cleanup of ${target.name} stopped`, err);
      result.failed = true;
    }
  }
  if (result.listings > 0 || result.uploads > 0 || result.failed) logEvent("expiration", "cleanup ran", result);
  return result;
}
