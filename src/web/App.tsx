import { useCallback, useEffect, useMemo, useState } from "react";
import type { PublicListing } from "../shared/api.ts";
import { AddSheet } from "./add/AddSheet.tsx";
import { currentPosition, locationAlreadyAllowed, type Position } from "./add/position.ts";
import { fetchListing, Problem } from "./api.ts";
import { DEFAULT_VIEW, GITHUB_REPO_URL } from "./config.ts";
import { ListingSheet } from "./listing/ListingSheet.tsx";
import type { GoogleMapType } from "./map/google.ts";
import { type FocusRequest, MapView } from "./map/MapView.tsx";
import type { TileSource } from "./map/tiles.ts";
import { useListings } from "./map/useListings.ts";
import { useBackgroundMusic } from "./music/useBackgroundMusic.ts";
import { Icon } from "./ui/Icon.tsx";
import { add, github, location as locationIcon, mapView, satellite, volumeOff, volumeOn } from "./ui/icons.ts";
import { WelcomeSheet } from "./welcome/WelcomeSheet.tsx";

const WELCOMED_KEY = "welcomed";
const MAP_TYPE_KEY = "map-type";
const PLACE_ZOOM = 16;

function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private browsing can refuse storage; nothing breaks without it.
  }
}

/** A shared place: /p/<token>, or the older /?l=<token>. */
const sharedToken = /^\/p\/([A-Za-z0-9_-]+)\/?$/.exec(location.pathname)?.[1] ?? new URLSearchParams(location.search).get("l");

export function App() {
  const [welcomed, setWelcomed] = useState(() => readStorage(WELCOMED_KEY) === "yes");
  const [area, setArea] = useState<string | null>(null);
  const [extra, setExtra] = useState<PublicListing[]>([]);
  const [selected, setSelected] = useState<PublicListing | null>(null);
  const [focus, setFocus] = useState<FocusRequest | null>(null);
  const [me, setMe] = useState<Position | null>(null);
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [mapType, setMapType] = useState<GoogleMapType>(() => (readStorage(MAP_TYPE_KEY) === "satellite" ? "satellite" : "roadmap"));
  const [tiles, setTiles] = useState<TileSource["id"] | null>(null);
  const music = useBackgroundMusic();
  const { listings, truncated, problem, serverOffsetMs, now } = useListings(area);
  const serverNow = now + serverOffsetMs;

  const flyTo = useCallback((latitude: number, longitude: number) => {
    setFocus({ latitude, longitude, zoom: PLACE_ZOOM, id: Date.now() });
  }, []);

  const visible = useMemo(() => {
    const byToken = new Map<string, PublicListing>();
    for (const l of [...extra, ...listings]) if (l.expiresAt > serverNow) byToken.set(l.token, l);
    return [...byToken.values()];
  }, [extra, listings, serverNow]);

  useEffect(() => {
    if (!sharedToken) return;
    let live = true;
    fetchListing(sharedToken)
      .then((listing) => {
        if (!live) return;
        setExtra((list) => [listing, ...list]);
        setSelected(listing);
        flyTo(listing.latitude, listing.longitude);
      })
      .catch((err: unknown) => {
        if (live) setNotice(err instanceof Problem ? err.message : "This place has expired.");
      });
    return () => {
      live = false;
    };
  }, [flyTo]);

  useEffect(() => {
    // Show where you are if you already allowed it, but keep the view on campus.
    let live = true;
    void (async () => {
      if (!(await locationAlreadyAllowed())) return;
      try {
        const found = await currentPosition({ fresh: false });
        if (!live) return;
        setMe(found);
      } catch {
        // The locate button explains any problem when it's tapped.
      }
    })();
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(id);
  }, [notice]);

  const locate = async () => {
    try {
      const found = await currentPosition({ fresh: true });
      setMe(found);
      flyTo(found.latitude, found.longitude);
    } catch (err) {
      setNotice(err instanceof Problem ? err.message : "Couldn't find you. Try again.");
    }
  };

  const join = () => {
    writeStorage(WELCOMED_KEY, "yes");
    setWelcomed(true);
    music.start();
  };

  const added = (listing: PublicListing) => {
    setAdding(false);
    setExtra((list) => [listing, ...list]);
    flyTo(listing.latitude, listing.longitude);
    setNotice("Added for one hour.");
  };

  const onSelect = useCallback((token: string) => setSelected(visible.find((l) => l.token === token) ?? null), [visible]);

  const hint = area === null ? "Zoom in to see places." : truncated ? "Zoom in to see them all." : problem;

  return (
    <div className={`app${welcomed ? "" : " app--blurred"}`}>
      <MapView
        initialView={DEFAULT_VIEW}
        listings={visible}
        selectedToken={selected?.token ?? null}
        focus={focus}
        me={me}
        onArea={setArea}
        onSelect={onSelect}
        mapType={mapType}
        onTiles={setTiles}
      />

      <div className="top-bar">
        <div className="top-bar-row">
          <a className="texture texture--icon" href={GITHUB_REPO_URL} target="_blank" rel="noopener noreferrer" aria-label="Star this project on GitHub">
            <span className="texture-face">
              <Icon icon={github} size={20} />
            </span>
          </a>
          <button
            type="button"
            className={`texture texture--icon${music.playing ? " texture--on" : ""}`}
            onClick={music.toggle}
            aria-label={music.playing ? "Turn music off" : "Turn music on"}
            aria-pressed={music.playing}
          >
            <span className="texture-face">
              <Icon icon={music.playing ? volumeOn : volumeOff} size={20} />
            </span>
          </button>
        </div>
        <button type="button" className="texture texture--icon" onClick={locate} aria-label="Show where I am">
          <span className="texture-face">
            <Icon icon={locationIcon} size={20} />
          </span>
        </button>
        {tiles === "google" && (
          <button
            type="button"
            className="texture texture--icon"
            onClick={() => {
              const next = mapType === "satellite" ? "roadmap" : "satellite";
              setMapType(next);
              writeStorage(MAP_TYPE_KEY, next);
            }}
            aria-label={mapType === "satellite" ? "Show the map" : "Show satellite view"}
          >
            <span className="texture-face">
              <Icon icon={mapType === "satellite" ? mapView : satellite} size={20} />
            </span>
          </button>
        )}
      </div>

      {hint && (
        <p className="map-hint" role="status">
          {hint}
        </p>
      )}

      <div className="bottom-bar">
        <button type="button" className="texture texture--metal" onClick={() => setAdding(true)}>
          <span className="texture-face">
            <Icon icon={add} size={20} />
            Add a place
          </span>
        </button>
      </div>

      {notice && (
        <p className="toast" role="status">
          {notice}
        </p>
      )}

      {!welcomed && <WelcomeSheet onJoin={join} />}
      {welcomed && adding && <AddSheet onClose={() => setAdding(false)} onAdded={added} onPinned={(p) => setMe(p)} />}
      {welcomed && !adding && selected && <ListingSheet listing={selected} serverNow={serverNow} onClose={() => setSelected(null)} />}
    </div>
  );
}
