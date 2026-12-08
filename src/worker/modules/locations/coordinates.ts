import { BBOX_MAX_SPAN_DEGREES } from "../../../shared/limits.ts";
import { AppError } from "../shared/errors.ts";

export type Location = { latitude: number; longitude: number };

/** West to east may cross the 180° line, in which case `west > east`. */
export type Area = { south: number; west: number; north: number; east: number };

/** About 11 cm. More digits only add noise from the phone's GPS. */
function round6(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

function isLatitude(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= -90 && value <= 90;
}

function isLongitude(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= -180 && value <= 180;
}

export function parseLocation(latitude: unknown, longitude: unknown): Location {
  if (!isLatitude(latitude) || !isLongitude(longitude)) throw new AppError("location_unreadable");
  return { latitude: round6(latitude), longitude: round6(longitude) };
}

/** `bbox=west,south,east,north`, the same order Leaflet's `toBBoxString()` uses. */
export function parseArea(raw: string | undefined): Area {
  if (!raw || raw.length > 120) throw new AppError("bad_request");
  const parts = raw.split(",").map((part) => (part.trim() === "" ? Number.NaN : Number(part)));
  if (parts.length !== 4) throw new AppError("bad_request");
  const [west, south, east, north] = parts as [number, number, number, number];
  if (!isLongitude(west) || !isLongitude(east) || !isLatitude(south) || !isLatitude(north) || south > north) {
    throw new AppError("bad_request");
  }
  const lngSpan = west <= east ? east - west : 360 - west + east;
  if (north - south > BBOX_MAX_SPAN_DEGREES || lngSpan > BBOX_MAX_SPAN_DEGREES) throw new AppError("area_too_large");
  return { south, west, north, east };
}
