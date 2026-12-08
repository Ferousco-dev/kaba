import * as L from "leaflet";
import { useEffect, useRef } from "react";
import type { PublicListing } from "../../shared/api.ts";
import { areaQuery } from "./area.ts";
import { PIN_HEIGHT, PIN_WIDTH, pinColor, pinSvg } from "./pins.ts";
import { type GoogleMapType, googleCopyright, googleTiles } from "./google.ts";
import { FALLBACK_TILES, PRIMARY_TILES, shouldFallBack, type TileSource } from "./tiles.ts";

export type View = { latitude: number; longitude: number; zoom: number };
export type FocusRequest = { latitude: number; longitude: number; zoom: number; id: number };

type MapViewProps = {
  initialView: View;
  listings: PublicListing[];
  selectedToken: string | null;
  focus: FocusRequest | null;
  me: { latitude: number; longitude: number } | null;
  onArea: (query: string | null) => void;
  onSelect: (token: string) => void;
  /** Google's normal map or satellite photos. Ignored when Google isn't in use. */
  mapType: GoogleMapType;
  /** Which tiles are showing, so the page knows whether Google's options apply. */
  onTiles: (id: TileSource["id"]) => void;
};

const GOOGLE_MAPS_KEY: string | undefined = import.meta.env.VITE_GOOGLE_MAPS_KEY || undefined;
const COPYRIGHT_DELAY_MS = 400;

function tileLayer(source: TileSource): L.TileLayer {
  return L.tileLayer(source.url, { maxZoom: source.maxZoom, subdomains: source.subdomains || "abc", attribution: source.attribution });
}

function pinIcon(token: string, selected: boolean): L.DivIcon {
  return L.divIcon({
    className: `map-pin${selected ? " map-pin--selected" : ""}`,
    html: pinSvg(pinColor(token)),
    iconSize: [PIN_WIDTH, PIN_HEIGHT],
    iconAnchor: [PIN_WIDTH / 2, PIN_HEIGHT - 1],
  });
}

/** Leaflet owns the map's DOM. This component keeps it in step with React state. */
export function MapView({ initialView, listings, selectedToken, focus, me, onArea, onSelect, mapType, onTiles }: MapViewProps) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const markers = useRef(new Map<string, L.Marker>());
  const meMarker = useRef<L.Marker | null>(null);
  const callbacks = useRef({ onArea, onSelect, onTiles });
  const firstView = useRef(initialView);

  useEffect(() => {
    callbacks.current = { onArea, onSelect, onTiles };
  });

  useEffect(() => {
    if (!container.current) return;
    const start = firstView.current;
    const instance = L.map(container.current, { zoomControl: false, attributionControl: true, worldCopyJump: true, minZoom: 3 });
    instance.setView([start.latitude, start.longitude], start.zoom);
    instance.attributionControl.setPrefix(false);

    const report = () => {
      const b = instance.getBounds();
      callbacks.current.onArea(areaQuery({ west: b.getWest(), south: b.getSouth(), east: b.getEast(), north: b.getNorth() }));
    };
    instance.on("moveend", report);
    report();
    map.current = instance;

    const pins = markers.current;
    return () => {
      instance.off("moveend", report);
      instance.remove();
      pins.clear();
      map.current = null;
      meMarker.current = null;
    };
  }, []);

  // Tiles: Google first (when a key is set), then OpenStreetMap, then OSM France.
  // Runs again when the map type changes, keeping the same map and pins.
  useEffect(() => {
    const instance = map.current;
    const box = container.current;
    if (!instance || !box) return;
    const sources: TileSource[] = [PRIMARY_TILES, FALLBACK_TILES];
    let current: { layer: L.TileLayer; source: TileSource } | null = null;
    let credit: string | null = null;
    let creditTimer = 0;
    let closed = false;

    const setCredit = (next: string | null) => {
      if (credit) instance.attributionControl.removeAttribution(credit);
      credit = next;
      if (credit) instance.attributionControl.addAttribution(credit);
    };
    const refreshCredit = () => {
      window.clearTimeout(creditTimer);
      const tiles = current?.source;
      if (tiles?.id !== "google") return setCredit(null);
      creditTimer = window.setTimeout(async () => {
        const b = instance.getBounds();
        const text = await googleCopyright(tiles, { zoom: instance.getZoom(), north: b.getNorth(), south: b.getSouth(), east: b.getEast(), west: b.getWest() });
        if (!closed && current?.source === tiles) setCredit(text);
      }, COPYRIGHT_DELAY_MS);
    };
    const show = (index: number) => {
      const source = sources[index];
      if (!source || closed) return;
      if (current) instance.removeLayer(current.layer);
      const layer = tileLayer(source);
      let loaded = 0;
      let failed = 0;
      layer.on("tileload", () => loaded++);
      layer.on("tileerror", () => {
        failed++;
        if (current?.layer === layer && shouldFallBack(loaded, failed)) show(index + 1);
      });
      current = { layer, source };
      layer.addTo(instance);
      box.classList.toggle("map--google", source.id === "google");
      callbacks.current.onTiles(source.id);
      refreshCredit();
    };
    const dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    void googleTiles(GOOGLE_MAPS_KEY, dark, { mapType, highDpi: window.devicePixelRatio > 1 }).then((google) => {
      if (google) sources.unshift(google);
      show(0);
    });
    instance.on("moveend", refreshCredit);

    return () => {
      closed = true;
      window.clearTimeout(creditTimer);
      instance.off("moveend", refreshCredit);
      // When the whole map is going away, Leaflet cleans up its own layers.
      if (map.current !== instance) return;
      setCredit(null);
      if (current) instance.removeLayer(current.layer);
    };
  }, [mapType]);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    const live = new Set(listings.map((l) => l.token));
    for (const [token, marker] of markers.current) {
      if (!live.has(token)) {
        marker.remove();
        markers.current.delete(token);
      }
    }
    for (const listing of listings) {
      const existing = markers.current.get(listing.token);
      const selected = listing.token === selectedToken;
      if (existing) {
        existing.setIcon(pinIcon(listing.token, selected));
        existing.setZIndexOffset(selected ? 1000 : 0);
        continue;
      }
      const marker = L.marker([listing.latitude, listing.longitude], {
        icon: pinIcon(listing.token, selected),
        keyboard: true,
        title: "Open this place",
        alt: "Place pin",
        riseOnHover: true,
      });
      marker.on("click", () => callbacks.current.onSelect(listing.token));
      marker.addTo(instance);
      markers.current.set(listing.token, marker);
    }
  }, [listings, selectedToken]);

  useEffect(() => {
    if (!focus || !map.current) return;
    map.current.flyTo([focus.latitude, focus.longitude], Math.max(map.current.getZoom(), focus.zoom), { duration: 0.6 });
  }, [focus]);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    if (!me) {
      meMarker.current?.remove();
      meMarker.current = null;
      return;
    }
    if (meMarker.current) {
      meMarker.current.setLatLng([me.latitude, me.longitude]);
      return;
    }
    meMarker.current = L.marker([me.latitude, me.longitude], {
      icon: L.divIcon({ className: "map-me", html: '<span class="map-me-dot"></span>', iconSize: [22, 22], iconAnchor: [11, 11] }),
      interactive: false,
      keyboard: false,
      zIndexOffset: 1000,
      title: "You are here",
    }).addTo(instance);
  }, [me]);

  return <div ref={container} className="map" role="application" aria-label="Map of places" />;
}
