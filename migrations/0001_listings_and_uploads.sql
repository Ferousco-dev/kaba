-- Times are Unix milliseconds set by the server. Nothing here outlives a listing by more than
-- a few minutes: the cleanup job removes rows (and their photos) once they expire.

CREATE TABLE uploads (
  id TEXT PRIMARY KEY,
  creator_hash TEXT NOT NULL,
  photo_type TEXT NOT NULL CHECK (photo_type IN ('image/webp', 'image/jpeg')),
  photo_size INTEGER NOT NULL CHECK (photo_size > 0),
  thumb_size INTEGER NOT NULL CHECK (thumb_size > 0),
  photo_key TEXT NOT NULL UNIQUE,
  thumb_key TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  CHECK (expires_at > created_at)
);

CREATE INDEX uploads_expires_at ON uploads (expires_at);
CREATE INDEX uploads_creator ON uploads (creator_hash, expires_at);

-- Only the location is required. A note and a photo are optional; a photo has all three
-- photo columns or none of them.
CREATE TABLE listings (
  id INTEGER PRIMARY KEY,
  share_token TEXT NOT NULL UNIQUE,
  latitude REAL NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude REAL NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  note TEXT CHECK (note IS NULL OR length(note) BETWEEN 1 AND 280),
  photo_type TEXT CHECK (photo_type IS NULL OR photo_type IN ('image/webp', 'image/jpeg')),
  photo_key TEXT UNIQUE,
  thumb_key TEXT UNIQUE,
  creator_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  CHECK (expires_at > created_at),
  CHECK ((photo_type IS NULL) = (photo_key IS NULL) AND (photo_key IS NULL) = (thumb_key IS NULL))
);

CREATE INDEX listings_expires_at ON listings (expires_at);
CREATE INDEX listings_position ON listings (latitude, longitude);
CREATE INDEX listings_creator ON listings (creator_hash, expires_at);
