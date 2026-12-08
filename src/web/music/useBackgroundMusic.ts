import { useCallback, useEffect, useRef, useState } from "react";
import { musicUrl, TRACKS, type TrackId } from "../../shared/music.ts";
import { cachedSong } from "./download.ts";

const PREFERENCE_KEY = "music";
/** The song files are already mixed soft (scripts/prepare-music.sh), so this stays gentle. */
const VOLUME = 0.6;

function shuffled(avoidFirst?: TrackId): TrackId[] {
  const ids: TrackId[] = TRACKS.map((t) => t.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j] as TrackId, ids[i] as TrackId];
  }
  if (avoidFirst && ids.length > 1 && ids[0] === avoidFirst) ids.push(ids.shift() as TrackId);
  return ids;
}

function wantsMusic(): boolean {
  try {
    return localStorage.getItem(PREFERENCE_KEY) !== "off";
  } catch {
    return true;
  }
}

function rememberChoice(on: boolean): void {
  try {
    localStorage.setItem(PREFERENCE_KEY, on ? "on" : "off");
  } catch {
    // Private browsing can refuse storage; the choice then lasts for this visit only.
  }
}

/**
 * Soft background songs in a shuffled loop. Browsers only allow sound after a tap, so music starts
 * on the visitor's first tap (or "Join the kaba"), unless they turned it off before. Each song
 * downloads in pieces (see download.ts), then plays from memory, so weak signal doesn't make it
 * stutter. Only the song about to play downloads; nothing downloads until music starts.
 */
export function useBackgroundMusic() {
  const audio = useRef<HTMLAudioElement | null>(null);
  const queue = useRef<TrackId[]>(shuffled());
  const position = useRef(0);
  const [playing, setPlaying] = useState(false);
  const wanted = useRef(false);
  const loading = useRef<TrackId | null>(null);
  const objectUrl = useRef<string | null>(null);

  /** Downloads the song, then plays it if music is still wanted. */
  const load = useCallback(async (player: HTMLAudioElement, id: TrackId) => {
    if (loading.current === id) return;
    loading.current = id;
    try {
      const url = URL.createObjectURL(await cachedSong(musicUrl(id)));
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
      objectUrl.current = url;
      player.src = url;
      if (wanted.current) await player.play();
    } catch {
      setPlaying(false);
    } finally {
      loading.current = null;
    }
  }, []);

  const element = useCallback((): HTMLAudioElement => {
    if (audio.current) return audio.current;
    const player = new Audio();
    player.volume = VOLUME;
    player.addEventListener("ended", () => {
      position.current += 1;
      if (position.current >= queue.current.length) {
        queue.current = shuffled(queue.current[queue.current.length - 1]);
        position.current = 0;
      }
      void load(player, queue.current[position.current] as TrackId);
    });
    player.addEventListener("pause", () => setPlaying(false));
    player.addEventListener("playing", () => setPlaying(true));
    audio.current = player;
    return player;
  }, [load]);

  const start = useCallback(() => {
    wanted.current = true;
    const player = element();
    if (!player.src) void load(player, queue.current[position.current] as TrackId);
    else void player.play().catch(() => setPlaying(false));
  }, [element, load]);

  const toggle = useCallback(() => {
    const player = element();
    if (player.paused) {
      rememberChoice(true);
      start();
    } else {
      rememberChoice(false);
      wanted.current = false;
      player.pause();
    }
  }, [element, start]);

  useEffect(() => {
    if (!wantsMusic()) return;
    const onFirstTap = () => start();
    document.addEventListener("pointerdown", onFirstTap, { once: true });
    return () => document.removeEventListener("pointerdown", onFirstTap);
  }, [start]);

  useEffect(
    () => () => {
      audio.current?.pause();
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    },
    [],
  );

  return { playing, start, toggle };
}
