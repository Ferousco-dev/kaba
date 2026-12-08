import { useEffect, useRef, useState } from "react";
import type { PublicListing } from "../../shared/api.ts";
import { fetchArea, Problem } from "../api.ts";

const POLL_MS = 30_000;
const DEBOUNCE_MS = 400;
const TICK_MS = 15_000;

type Loaded = { query: string; listings: PublicListing[]; truncated: boolean };

export type ListingsState = {
  listings: PublicListing[];
  truncated: boolean;
  problem: string | null;
  /** Server time minus this device's time, so expiry is judged by the server's clock. */
  serverOffsetMs: number;
  now: number;
};

/**
 * Pins for the visible area. Asks again when the map moves, every 30 seconds while the page is
 * visible, and never while it's hidden. Pins that pass their expiry vanish even between polls.
 */
export function useListings(query: string | null): ListingsState {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const etags = useRef(new Map<string, string>());

  useEffect(() => {
    if (!query) return;
    let live = true;
    let controller: AbortController | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const load = async () => {
      if (document.visibilityState !== "visible") return;
      controller?.abort();
      controller = new AbortController();
      try {
        const result = await fetchArea(query, etags.current.get(query) ?? null, controller.signal);
        if (!live) return;
        setServerOffsetMs(result.serverOffsetMs);
        setProblem(null);
        if (result.changed) {
          if (result.etag) etags.current.set(query, result.etag);
          setLoaded({ query, listings: result.data.listings, truncated: result.data.truncated });
        }
      } catch (err) {
        if (!live || controller?.signal.aborted) return;
        setProblem(err instanceof Problem ? err.message : "Couldn't load places. Retrying.");
      }
    };

    const schedule = (delay: number) => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        await load();
        if (live) schedule(POLL_MS);
      }, delay);
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") schedule(0);
    };

    schedule(DEBOUNCE_MS);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      live = false;
      clearTimeout(timer);
      controller?.abort();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [query]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(id);
  }, []);

  const current = loaded && loaded.query === query ? loaded : null;
  const serverNow = now + serverOffsetMs;
  return {
    listings: current ? current.listings.filter((l) => l.expiresAt > serverNow) : [],
    truncated: current?.truncated ?? false,
    problem,
    serverOffsetMs,
    now,
  };
}
