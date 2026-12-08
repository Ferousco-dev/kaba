import { plugPlace } from "../../shared/campus.ts";
import { CARD_MAX_BYTES } from "../../shared/limits.ts";

/**
 * Draws a pin's share card, "Plug dey at Senate Building" on the Kaba background, and sends it
 * once. The phone does the drawing so the server only stores a small JPEG. A failure here never
 * matters: the link then shows the main picture.
 */
const WIDTH = 1200;
const HEIGHT = 630;
const TEXT_WIDTH = 860;
const FONT = "Aspekta, system-ui, sans-serif";

/** The biggest font size, from `max` down to `min`, at which `width(size)` fits. */
export function fitSize(width: (size: number) => number, max: number, min: number, room: number): number {
  for (let size = max; size > min; size -= 4) if (width(size) <= room) return size;
  return min;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("background did not load"));
    image.src = src;
  });
}

export async function drawCard(latitude: number, longitude: number): Promise<Blob | null> {
  const place = plugPlace(latitude, longitude);
  const [background] = await Promise.all([loadImage("/og-card-bg.jpg"), document.fonts.load(`600 96px Aspekta`)]);
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.drawImage(background, 0, 0, WIDTH, HEIGHT);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  const lead = place.name ? place.lead : "Plug dey";
  const name = place.name ?? "here";
  ctx.fillStyle = "#ffffff";
  ctx.font = `500 84px ${FONT}`;
  ctx.fillText(lead, WIDTH / 2, 258);

  const size = fitSize((s) => {
    ctx.font = `600 ${s}px ${FONT}`;
    return ctx.measureText(name).width;
  }, 96, 48, TEXT_WIDTH);
  ctx.font = `600 ${size}px ${FONT}`;
  ctx.fillStyle = "#f2e15a";
  ctx.fillText(name, WIDTH / 2, 258 + 14 + size);

  ctx.fillStyle = "#8a8a8a";
  ctx.font = `500 28px ${FONT}`;
  ctx.fillText("kaba.appmd.dev  ·  gone in 1 hour", WIDTH / 2, 590);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  return blob && blob.size <= CARD_MAX_BYTES ? blob : null;
}

/** Best effort, in the background: draw the card and send it. */
export async function sendCard(token: string, latitude: number, longitude: number): Promise<boolean> {
  try {
    const blob = await drawCard(latitude, longitude);
    if (!blob) return false;
    const res = await fetch(`/api/listings/${encodeURIComponent(token)}/card`, {
      method: "PUT",
      headers: { "Content-Type": "image/jpeg" },
      body: blob,
    });
    return res.ok;
  } catch {
    return false;
  }
}
