import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { ApiError } from "../../../shared/api.ts";
import { currentRequestId } from "./log.ts";

const ERRORS = {
  bad_request: [400, "Something's off. Refresh and try again."],
  location_unreadable: [400, "Couldn't read your location."],
  area_too_large: [400, "Zoom in to see places."],
  note_too_long: [400, "Keep the note under 280 characters."],
  photo_too_large: [413, "Photo too big. Take it again."],
  request_too_large: [413, "That's too big to send."],
  origin_not_allowed: [403, "Open the app and try again."],
  not_found: [404, "This place has expired."],
  not_yours: [403, "Only who added it can do that."],
  upload_missing: [409, "Photo didn't upload. Try again."],
  photo_unreadable: [422, "Can't use that photo. Try another."],
  too_many_requests: [429, "Slow down a little. Try again soon."],
  posting_limit: [429, "That's a lot this hour. Try later."],
  busy: [503, "Busy right now. Try again soon."],
  not_configured: [503, "Not available right now."],
  server_error: [500, "Something went wrong. Try again."],
} as const satisfies Record<string, readonly [ContentfulStatusCode, string]>;

export type ErrorCode = keyof typeof ERRORS;

/** An expected failure with a code we can show. Anything else becomes `server_error`. */
export class AppError extends Error {
  readonly code: ErrorCode;
  constructor(code: ErrorCode) {
    super(code);
    this.name = "AppError";
    this.code = code;
  }
}

export function errorBody(code: ErrorCode): ApiError {
  const requestId = currentRequestId();
  return { ok: false, error: code, message: ERRORS[code][1], ...(requestId ? { requestId } : {}) };
}

export function errorResponse(c: Context, code: ErrorCode): Response {
  c.header("Cache-Control", "no-store");
  return c.json(errorBody(code), ERRORS[code][0]);
}

export function errorStatus(code: ErrorCode): ContentfulStatusCode {
  return ERRORS[code][0];
}
