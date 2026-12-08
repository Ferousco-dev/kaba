/**
 * Map tiles. Google comes first when a key is set (see google.ts). Next is
 * OpenStreetMap's own server; if it starts failing (blocked or
 * overloaded on a busy day), the map switches to the Humanitarian style hosted by
 * OpenStreetMap France, on separate servers. Both draw the same OpenStreetMap data, need no
 * key, and must be credited. (CARTO was tried first; it now needs a key.)
 */
export type TileSource = { id: "google" | "osm" | "hot"; url: string; subdomains: string; maxZoom: number; attribution: string };

const OSM_CREDIT = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>';

export const PRIMARY_TILES: TileSource = {
  id: "osm",
  url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  subdomains: "",
  maxZoom: 19,
  attribution: OSM_CREDIT,
};

export const FALLBACK_TILES: TileSource = {
  id: "hot",
  url: "https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png",
  subdomains: "abc",
  maxZoom: 19,
  attribution: `${OSM_CREDIT}, tiles by <a href="https://www.openstreetmap.fr/" target="_blank" rel="noopener noreferrer">OSM France</a>`,
};

const MIN_FAILURES = 4;

/** Switch once failures pile up and clearly outnumber the tiles that loaded. */
export function shouldFallBack(loaded: number, failed: number): boolean {
  return failed >= MIN_FAILURES && failed > loaded;
}
