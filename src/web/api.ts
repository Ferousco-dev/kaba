import type {
  ApiError,
  AreaResponse,
  CreateListingRequest,
  ListingResponse,
  PublicListing,
  StartUploadRequest,
  StartUploadResponse,
  UploadTarget,
} from "../shared/api.ts";

const OFFLINE = "You're offline. Check your connection.";
const GENERIC = "Something went wrong. Try again.";

/** A problem we can show as-is. Raw network or exception text never reaches the screen. */
export class Problem extends Error {
  readonly code: string;
  constructor(message: string, code: string) {
    super(message);
    this.name = "Problem";
    this.code = code;
  }
}

async function send(path: string, init: RequestInit = {}): Promise<Response> {
  try {
    return await fetch(path, init);
  } catch {
    throw new Problem(OFFLINE, "offline");
  }
}

async function readJson<T>(res: Response): Promise<T> {
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new Problem(GENERIC, "unreadable");
  }
  if (!res.ok) {
    const error = body as Partial<ApiError>;
    throw new Problem(typeof error.message === "string" ? error.message : GENERIC, typeof error.error === "string" ? error.error : "unknown");
  }
  return body as T;
}

function postJson<T>(path: string, body: unknown): Promise<T> {
  return send(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((res) => readJson<T>(res));
}

export function startUpload(request: StartUploadRequest): Promise<StartUploadResponse> {
  return postJson("/api/uploads", request);
}

export async function uploadPhoto(target: UploadTarget, blob: Blob): Promise<void> {
  const res = await send(target.url, { method: target.method, headers: target.headers, body: blob });
  if (!res.ok) throw new Problem("Photo didn't upload. Try again.", "upload_failed");
}

export async function createListing(request: CreateListingRequest): Promise<PublicListing> {
  return (await postJson<ListingResponse>("/api/listings", request)).listing;
}

export async function fetchListing(token: string): Promise<PublicListing> {
  return (await readJson<ListingResponse>(await send(`/api/listings/${encodeURIComponent(token)}`))).listing;
}

export type AreaResult =
  | { changed: false; serverOffsetMs: number }
  | { changed: true; serverOffsetMs: number; etag: string | null; data: AreaResponse };

/** Asks with the last ETag so an unchanged map costs a tiny 304 reply. */
export async function fetchArea(bbox: string, etag: string | null, signal: AbortSignal): Promise<AreaResult> {
  const headers: Record<string, string> = etag ? { "If-None-Match": etag } : {};
  const res = await send(`/api/listings?bbox=${encodeURIComponent(bbox)}`, { headers, signal });
  const serverDate = Date.parse(res.headers.get("date") ?? "");
  const serverOffsetMs = Number.isFinite(serverDate) ? serverDate - Date.now() : 0;
  if (res.status === 304) return { changed: false, serverOffsetMs };
  const data = await readJson<AreaResponse>(res);
  return { changed: true, serverOffsetMs, etag: res.headers.get("etag"), data };
}

export function photoUrl(token: string, size: "thumb" | "full"): string {
  return `/api/listings/${encodeURIComponent(token)}/photo?size=${size}`;
}
