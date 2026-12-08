import { BBOX_MAX_SPAN_DEGREES } from "../../shared/limits.ts";

export type Bounds = { west: number; south: number; east: number; north: number };

export function wrapLongitude(lng: number): number {
  const wrapped = ((((lng + 180) % 360) + 360) % 360) - 180;
  return wrapped === -180 && lng > 0 ? 180 : wrapped;
}

function clampLatitude(lat: number): number {
  return Math.max(-90, Math.min(90, lat));
}

const round = (value: number) => Math.round(value * 1e4) / 1e4;

/**
 * The `bbox` the API expects, or null when the view is too zoomed out to ask for pins.
 * Leaflet lets longitudes run past ±180 as you pan around the world, so they are wrapped back.
 */
export function areaQuery(bounds: Bounds): string | null {
  if (bounds.east - bounds.west > BBOX_MAX_SPAN_DEGREES) return null;
  const south = clampLatitude(bounds.south);
  const north = clampLatitude(bounds.north);
  if (north - south > BBOX_MAX_SPAN_DEGREES) return null;
  return [wrapLongitude(bounds.west), south, wrapLongitude(bounds.east), north].map(round).join(",");
}
