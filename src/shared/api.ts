import type { PhotoType } from "./limits.ts";

/** A listing as the API shows it. Photos are fetched by token, never by storage key. */
export type PublicListing = {
  token: string;
  latitude: number;
  longitude: number;
  note: string | null;
  hasPhoto: boolean;
  createdAt: number;
  expiresAt: number;
};

export type ApiError = { ok: false; error: string; message: string; requestId?: string };

export type StartUploadRequest = { photoType: PhotoType; photoSize: number; thumbSize: number };

export type UploadTarget = { url: string; method: "PUT"; headers: Record<string, string> };

export type StartUploadResponse = {
  ok: true;
  uploadId: string;
  expiresAt: number;
  photo: UploadTarget;
  thumb: UploadTarget;
};

export type CreateListingRequest = { latitude: number; longitude: number; note?: string; uploadId?: string };

export type ListingResponse = { ok: true; listing: PublicListing };

export type AreaResponse = { ok: true; listings: PublicListing[]; truncated: boolean };
