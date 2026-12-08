import { PHOTO_MAX_BYTES, PHOTO_MAX_EDGE, type PhotoType, THUMB_MAX_BYTES, THUMB_MAX_EDGE } from "../../shared/limits.ts";
import { Problem } from "../api.ts";

export type CompressedPhoto = { type: PhotoType; photo: Blob; thumb: Blob };

const QUALITIES = [0.82, 0.7, 0.58, 0.45];
const UNREADABLE = "Can't use that photo. Try another.";

export function fitWithin(width: number, height: number, maxEdge: number): { width: number; height: number } {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

let supportedType: Promise<PhotoType> | null = null;

/** Safari can't encode WebP and quietly hands back PNG, so test once and fall back to JPEG. */
function photoType(): Promise<PhotoType> {
  supportedType ??= (async () => {
    const probe = document.createElement("canvas");
    probe.width = probe.height = 2;
    const blob = await toBlob(probe, "image/webp", 0.8);
    return blob?.type === "image/webp" ? "image/webp" : "image/jpeg";
  })();
  return supportedType;
}

async function encode(bitmap: ImageBitmap, maxEdge: number, maxBytes: number, type: PhotoType): Promise<Blob> {
  let edge = maxEdge;
  for (let attempt = 0; attempt < 3; attempt++) {
    const size = fitWithin(bitmap.width, bitmap.height, edge);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Problem(UNREADABLE, "no_canvas");
    context.drawImage(bitmap, 0, 0, size.width, size.height);

    for (const quality of QUALITIES) {
      const blob = await toBlob(canvas, type, quality);
      if (blob && blob.type === type && blob.size <= maxBytes) return blob;
    }
    edge = Math.round(edge * 0.75);
  }
  throw new Problem(UNREADABLE, "too_large");
}

/**
 * Shrinks the camera photo before upload. Drawing it onto a canvas also drops the file's hidden
 * details (EXIF), such as the exact GPS position and the phone model.
 */
export async function compressPhoto(file: File): Promise<CompressedPhoto> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Problem(UNREADABLE, "decode");
  }
  try {
    const type = await photoType();
    const photo = await encode(bitmap, PHOTO_MAX_EDGE, PHOTO_MAX_BYTES, type);
    const thumb = await encode(bitmap, THUMB_MAX_EDGE, THUMB_MAX_BYTES, type);
    return { type, photo, thumb };
  } finally {
    bitmap.close();
  }
}
