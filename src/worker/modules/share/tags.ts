import type { PublicListing } from "../../../shared/api.ts";
import { plugTitle } from "../../../shared/campus.ts";

export type ShareTags = { title: string; description: string; url: string; image: string; imageAlt: string; photo: boolean };

const NOTE_MAX = 90;

function clip(text: string, max: number): string {
  const oneLine = text.replace(/\s+/g, " ").trim();
  return oneLine.length <= max ? oneLine : `${oneLine.slice(0, max - 1).trimEnd()}…`;
}

/**
 * What a shared link shows in WhatsApp, X and others: "Plug dey at Senate Building", the note
 * and time left, and the pin's share card (or its photo, or the main picture).
 */
export function shareTags(origin: string, token: string, listing: PublicListing | null, now: number, card = false): ShareTags {
  const url = `${origin}/p/${token}`;
  const fallbackImage = `${origin}/og-image.png`;
  if (!listing) {
    return {
      title: "This rice spot don finish",
      description: "Pins last one hour. Open Kaba to see where rice dey now.",
      url,
      image: fallbackImage,
      imageAlt: "Drop a pin, start the convo, find your rice plug.",
      photo: false,
    };
  }
  const minutesLeft = Math.max(1, Math.ceil((listing.expiresAt - now) / 60_000));
  const title = plugTitle(listing.latitude, listing.longitude);
  const note = listing.note ? `"${clip(listing.note, NOTE_MAX)}" ` : "";
  const description = `${note}Gone in ${minutesLeft} min. Tap to see the spot on the map.`;
  if (card) {
    return { title, description, url, image: `${origin}/api/listings/${token}/card`, imageAlt: title, photo: false };
  }
  return {
    title,
    description,
    url,
    image: listing.hasPhoto ? `${origin}/api/listings/${token}/photo?size=full` : fallbackImage,
    imageAlt: listing.hasPhoto ? `Photo of the spot: ${title}` : "Drop a pin, start the convo, find your rice plug.",
    photo: listing.hasPhoto,
  };
}

function escapeAttribute(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function setMeta(html: string, attr: "property" | "name", key: string, value: string): string {
  const pattern = new RegExp(`(<meta ${attr}="${key.replace(/[:]/g, "\\:")}" content=")[^"]*(")`);
  return html.replace(pattern, `$1${escapeAttribute(value)}$2`);
}

/** Fills the share tags in the built index.html. The tags themselves are written in index.html. */
export function withShareTags(html: string, tags: ShareTags): string {
  let out = html.replace(/<title>[^<]*<\/title>/, `<title>${escapeAttribute(tags.title)}</title>`);
  for (const [attr, key, value] of [
    ["name", "description", tags.description],
    ["property", "og:title", tags.title],
    ["property", "og:description", tags.description],
    ["property", "og:url", tags.url],
    ["property", "og:image", tags.image],
    ["property", "og:image:alt", tags.imageAlt],
    ["name", "twitter:title", tags.title],
    ["name", "twitter:description", tags.description],
    ["name", "twitter:image", tags.image],
  ] as const) {
    out = setMeta(out, attr, key, value);
  }
  // A place's photo isn't 1200x630, so drop the fixed size and let apps measure it.
  if (tags.photo) out = out.replace(/\s*<meta property="og:image:(width|height)" content="[^"]*" \/>/g, "");
  return out;
}
