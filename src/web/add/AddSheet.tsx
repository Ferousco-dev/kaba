import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import type { PublicListing } from "../../shared/api.ts";
import { NOTE_MAX_LENGTH } from "../../shared/limits.ts";
import { Problem } from "../api.ts";
import { Icon } from "../ui/Icon.tsx";
import { camera, location, remove, tick } from "../ui/icons.ts";
import { Sheet } from "../ui/Sheet.tsx";
import { type AddStep, addPlace } from "./addPlace.ts";
import { type CompressedPhoto, compressPhoto } from "./compress.ts";
import { currentPosition, type Position } from "./position.ts";

type AddSheetProps = {
  onClose: () => void;
  onAdded: (listing: PublicListing) => void;
  onPinned: (position: Position) => void;
};

type PhotoState = { status: "none" } | { status: "working" } | { status: "ready"; photo: CompressedPhoto; preview: string };

const STEP_LABEL: Record<AddStep, string> = { uploading: "Sending your photo...", saving: "Adding to the list..." };

function messageOf(err: unknown): string {
  return err instanceof Problem ? err.message : "Something went wrong. Try again.";
}

/** Pin your location (required), then say something and take a photo if you like. */
export function AddSheet({ onClose, onAdded, onPinned }: AddSheetProps) {
  const [position, setPosition] = useState<Position | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<PhotoState>({ status: "none" });
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [step, setStep] = useState<AddStep | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const noteId = useId();
  const noteCountId = useId();

  const preview = photo.status === "ready" ? photo.preview : null;
  useEffect(() => {
    if (!preview) return;
    return () => URL.revokeObjectURL(preview);
  }, [preview]);

  const pin = async () => {
    setLocating(true);
    setLocationError(null);
    try {
      const found = await currentPosition({ fresh: true });
      setPosition(found);
      onPinned(found);
    } catch (err) {
      setLocationError(messageOf(err));
    } finally {
      setLocating(false);
    }
  };

  const takePhoto = async (file: File | undefined) => {
    if (!file) return;
    setPhotoError(null);
    setPhoto({ status: "working" });
    try {
      const compressed = await compressPhoto(file);
      setPhoto({ status: "ready", photo: compressed, preview: URL.createObjectURL(compressed.thumb) });
    } catch (err) {
      setPhoto({ status: "none" });
      setPhotoError(messageOf(err));
    } finally {
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!position || step) return;
    setFormError(null);
    try {
      const listing = await addPlace({ position, note, photo: photo.status === "ready" ? photo.photo : null }, setStep);
      onAdded(listing);
    } catch (err) {
      setFormError(messageOf(err));
      setStep(null);
    }
  };

  const busy = step !== null;
  const noteLength = [...note].length;

  return (
    <Sheet title="Add a place" onClose={onClose}>
      <form className="add-form" onSubmit={submit} noValidate>
        {formError && (
          <p className="form-error" role="alert">
            {formError}
          </p>
        )}

        <div className="add-field">
          <button type="button" className={`add-pin${position ? " add-pin--done" : ""}`} onClick={pin} disabled={locating || busy}>
            <span className="add-pin-icon">
              <Icon icon={position ? tick : location} />
            </span>
            <span className="add-pin-text">
              <span className="add-pin-title">{locating ? "Finding you..." : position ? "Location pinned" : "Pin my current location"}</span>
              <span className="add-pin-sub">
                {position ? `Within about ${Math.max(1, Math.round(position.accuracy))} m. Tap to pin again.` : "Needed so people can find the place."}
              </span>
            </span>
          </button>
          {locationError && <p className="field-error">{locationError}</p>}
        </div>

        <div className="add-field">
          <label htmlFor={noteId} className="field-label">
            About this place <span className="field-optional">Optional</span>
          </label>
          <textarea
            id={noteId}
            className="field"
            rows={3}
            value={note}
            maxLength={NOTE_MAX_LENGTH}
            onChange={(e) => setNote(e.target.value)}
            placeholder="What's there? Jollof, fried rice, which hall, who to ask."
            aria-describedby={noteCountId}
            disabled={busy}
          />
          <span id={noteCountId} className="field-count">
            {noteLength}/{NOTE_MAX_LENGTH}
          </span>
        </div>

        <div className="add-field">
          <span className="field-label">
            Photo <span className="field-optional">Optional</span>
          </span>
          {photo.status === "ready" ? (
            <div className="add-photo">
              <img src={photo.preview} alt="Your photo of this place" className="add-photo-img" />
              <button type="button" className="icon-button" onClick={() => setPhoto({ status: "none" })} aria-label="Remove photo" disabled={busy}>
                <Icon icon={remove} size={20} />
              </button>
            </div>
          ) : (
            <button type="button" className="add-camera" onClick={() => fileInput.current?.click()} disabled={photo.status === "working" || busy}>
              <Icon icon={camera} />
              {photo.status === "working" ? "Getting your photo ready..." : "Take a photo"}
            </button>
          )}
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            capture="environment"
            className="visually-hidden"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => void takePhoto(e.target.files?.[0])}
          />
          {photoError && <p className="field-error">{photoError}</p>}
        </div>

        <button type="submit" className="button button--primary" disabled={!position || busy || photo.status === "working"}>
          {step ? STEP_LABEL[step] : "Add to list"}
        </button>
        <p className="add-hint">Places stay up for one hour, then disappear.</p>
      </form>
    </Sheet>
  );
}
