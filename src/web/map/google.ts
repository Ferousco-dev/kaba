import type { TileSource } from "./tiles.ts";

/**
 * Google map tiles through the Map Tiles API. A session is made once and kept for a
 * day less than Google's two weeks. Any failure returns null, and the map uses
 * OpenStreetMap instead. Google's rules: show "Google Maps" and the copyright text
 * for the area on screen, don't change the tile images (so dark mode is a Google
 * style, not our CSS filter), and don't store tiles.
 */
const API = "https://tile.googleapis.com";
const SESSION_KEY = "kaba.google-session";

export type GoogleMapType = "roadmap" | "satellite";
const DAY_MS = 24 * 60 * 60 * 1000;
const TIMEOUT_MS = 5000;

type Storage = Pick<globalThis.Storage, "getItem" | "setItem">;
type Fetch = typeof fetch;
type Saved = { session: string; expiresAt: number };

/** Google's night look, so dark mode stays dark without filtering the images. */
const DARK_STYLES = [
  { elementType: "geometry", stylers: [{ color: "#1d2433" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#9aa3b5" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#111622" }] },
  { featureType: "poi", elementType: "geometry", stylers: [{ color: "#232b3b" }] },
  { featureType: "poi.park", elementType: "geometry", stylers: [{ color: "#1f3328" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#3a4356" }] },
  { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#1a2030" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#58627a" }] },
  { featureType: "transit", elementType: "geometry", stylers: [{ color: "#2b3345" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#0f1a2b" }] },
];

function readSaved(storage: Storage, slot: string): Saved | null {
  try {
    const saved = JSON.parse(storage.getItem(slot) ?? "null") as Saved | null;
    return saved && typeof saved.session === "string" && typeof saved.expiresAt === "number" ? saved : null;
  } catch {
    return null;
  }
}

function source(key: string, session: string): TileSource {
  const q = `session=${encodeURIComponent(session)}&key=${encodeURIComponent(key)}`;
  return { id: "google", url: `${API}/v1/2dtiles/{z}/{x}/{y}?${q}`, subdomains: "", maxZoom: 21, attribution: "Google Maps" };
}

export async function googleTiles(
  key: string | undefined,
  dark: boolean,
  options: { mapType?: GoogleMapType; now?: number; storage?: Storage; fetchFn?: Fetch; highDpi?: boolean } = {},
): Promise<TileSource | null> {
  if (!key) return null;
  const mapType = options.mapType ?? "roadmap";
  const now = options.now ?? Date.now();
  const storage = options.storage ?? localStorage;
  const fetchFn = options.fetchFn ?? fetch;
  // Satellite photos have no styles, so one session serves light and dark.
  const styled = mapType === "roadmap" && dark;
  const slot = `${SESSION_KEY}.${mapType}${styled ? ".dark" : ""}`;

  const saved = readSaved(storage, slot);
  if (saved && saved.expiresAt > now) return source(key, saved.session);

  try {
    const res = await fetchFn(`${API}/v1/createSession?key=${encodeURIComponent(key)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mapType,
        language: "en",
        region: "NG",
        ...(options.highDpi ? { highDpi: true } : {}),
        ...(styled ? { styles: DARK_STYLES } : {}),
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { session?: unknown; expiry?: unknown };
    if (typeof body.session !== "string") return null;
    const expiry = Number(body.expiry) * 1000;
    const expiresAt = Number.isFinite(expiry) ? expiry - DAY_MS : now + DAY_MS;
    try {
      storage.setItem(slot, JSON.stringify({ session: body.session, expiresAt } satisfies Saved));
    } catch {
      // Private mode can refuse storage; the session still works for this visit.
    }
    return source(key, body.session);
  } catch {
    return null;
  }
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Google's copyright text for the area on screen, made safe for Leaflet's credit line (which takes HTML). */
export async function googleCopyright(
  tiles: TileSource,
  view: { zoom: number; north: number; south: number; east: number; west: number },
  fetchFn: Fetch = fetch,
): Promise<string | null> {
  const query = new URL(tiles.url.replace("{z}/{x}/{y}", "0/0/0")).searchParams;
  const params = new URLSearchParams({
    session: query.get("session") ?? "",
    key: query.get("key") ?? "",
    zoom: String(Math.round(view.zoom)),
    north: String(view.north),
    south: String(view.south),
    east: String(view.east),
    west: String(view.west),
  });
  try {
    const res = await fetchFn(`${API}/tile/v1/viewport?${params}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return null;
    const body = (await res.json()) as { copyright?: unknown };
    return typeof body.copyright === "string" && body.copyright ? escapeHtml(body.copyright) : null;
  } catch {
    return null;
  }
}
