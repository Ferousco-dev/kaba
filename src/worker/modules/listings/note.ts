import { NOTE_MAX_LENGTH } from "../../../shared/limits.ts";
import { AppError } from "../shared/errors.ts";

/**
 * Control characters and the invisible direction marks that can make text read differently
 * from what it is (U+202A to U+202E, U+2066 to U+2069). Newlines and the emoji joiner stay.
 */
const HIDDEN = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F​‎‏‪-‮⁠⁦-⁩﻿]/g;

/** The optional note on a listing, cleaned up. Shown as plain text, never as HTML. */
export function parseNote(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== "string") throw new AppError("bad_request");
  const cleaned = raw
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(HIDDEN, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (cleaned === "") return null;
  if ([...cleaned].length > NOTE_MAX_LENGTH) throw new AppError("note_too_long");
  return cleaned;
}
