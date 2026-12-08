import type { PublicListing } from "../../shared/api.ts";
import { createListing, startUpload, uploadPhoto } from "../api.ts";
import { sendCard } from "../share/card.ts";
import type { CompressedPhoto } from "./compress.ts";
import type { Position } from "./position.ts";

export type AddInput = { position: Position; note: string; photo: CompressedPhoto | null };
export type AddStep = "uploading" | "saving";

/** Sends a new place to the list. The photo, when there is one, goes straight to storage first. */
export async function addPlace(input: AddInput, onStep: (step: AddStep) => void): Promise<PublicListing> {
  const note = input.note.trim();
  const base = {
    latitude: input.position.latitude,
    longitude: input.position.longitude,
    ...(note ? { note } : {}),
  };

  if (!input.photo) {
    onStep("saving");
    return withCard(await createListing(base));
  }

  onStep("uploading");
  const { photo } = input;
  const upload = await startUpload({ photoType: photo.type, photoSize: photo.photo.size, thumbSize: photo.thumb.size });
  await Promise.all([uploadPhoto(upload.photo, photo.photo), uploadPhoto(upload.thumb, photo.thumb)]);

  onStep("saving");
  return withCard(await createListing({ ...base, uploadId: upload.uploadId }));
}

/** Starts the share card in the background; adding the place never waits for it. */
function withCard(listing: PublicListing): PublicListing {
  void sendCard(listing.token, listing.latitude, listing.longitude);
  return listing;
}
