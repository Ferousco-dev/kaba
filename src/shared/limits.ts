export const LISTING_LIFETIME_MS = 60 * 60 * 1000;

export const PHOTO_TYPES = ["image/webp", "image/jpeg"] as const;
export type PhotoType = (typeof PHOTO_TYPES)[number];

export const PHOTO_MAX_BYTES = 800 * 1024;
export const THUMB_MAX_BYTES = 80 * 1024;
export const PHOTO_MAX_EDGE = 1600;
export const THUMB_MAX_EDGE = 400;

export const NOTE_MAX_LENGTH = 280;

export const BBOX_MAX_SPAN_DEGREES = 10;
export const AREA_RESULT_LIMIT = 200;

export const PHOTO_SIZES = ["thumb", "full"] as const;
export type PhotoSize = (typeof PHOTO_SIZES)[number];

export function isPhotoType(value: unknown): value is PhotoType {
  return typeof value === "string" && (PHOTO_TYPES as readonly string[]).includes(value);
}

/** The share card a phone draws for its new pin (src/web/share/card.ts): 1200x630 JPEG or WebP. */
export const CARD_MAX_BYTES = 250 * 1024;
/** Only the person who added the pin, and only soon after, can give it a card. */
export const CARD_WINDOW_MS = 10 * 60 * 1000;
