const encoder = new TextEncoder();

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function toHex(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return Array.from(view, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** 128 random bits as 22 URL-safe characters. Too many to guess or walk through. */
export function randomToken(): string {
  return base64Url(crypto.getRandomValues(new Uint8Array(16)));
}

export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{22}$/;

export async function hmac(key: ArrayBuffer | Uint8Array | string, message: string): Promise<ArrayBuffer> {
  const raw = typeof key === "string" ? encoder.encode(key) : key;
  const cryptoKey = await crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(message));
}

export async function sha256Hex(message: string): Promise<string> {
  return toHex(await crypto.subtle.digest("SHA-256", encoder.encode(message)));
}

/** A keyed hash of the visitor's IP, so rate limits work without storing the address itself. */
export async function visitorHash(secret: string, ip: string): Promise<string> {
  return toHex(await hmac(secret, `visitor:${ip}`)).slice(0, 32);
}
