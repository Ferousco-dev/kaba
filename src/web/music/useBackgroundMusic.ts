import { useCallback, useEffect, useRef, useState } from "react";
import { musicUrl, TRACKS, type TrackId } from "../../shared/music.ts";

const PREFERENCE_KEY = "music";
const VOLUME = 0.35;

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
 * on the visitor's first tap (or "Join the kaba"), unless they turned it off before. The player
 * streams each song in pieces; nothing downloads until it starts.
 */
export function useBackgroundMusic() {
  const audio = useRef<HTMLAudioElement | null>(null);
  const queue = useRef<TrackId[]>(shuffled());
  const position = useRef(0);
  const [playing, setPlaying] = useState(false);

  const element = useCallback((): HTMLAudioElement => {
    if (audio.current) return audio.current;
    const player = new Audio();
    player.preload = "none";
    player.volume = VOLUME;
    player.addEventListener("ended", () => {
      position.current += 1;
      if (position.current >= queue.current.length) {
        queue.current = shuffled(queue.current[queue.current.length - 1]);
        position.current = 0;
      }
      player.src = musicUrl(queue.current[position.current] as TrackId);
      void player.play().catch(() => setPlaying(false));
    });
    player.addEventListener("pause", () => setPlaying(false));
    player.addEventListener("playing", () => setPlaying(true));
    audio.current = player;
    return player;
  }, []);

  const start = useCallback(() => {
    const player = element();
    if (!player.src) player.src = musicUrl(queue.current[position.current] as TrackId);
    void player.play().catch(() => setPlaying(false));
  }, [element]);

  const toggle = useCallback(() => {
    const player = element();
    if (player.paused) {
      rememberChoice(true);
      start();
    } else {
      rememberChoice(false);
      player.pause();
    }
  }, [element, start]);

  useEffect(() => {
    if (!wantsMusic()) return;
    const onFirstTap = () => start();
    document.addEventListener("pointerdown", onFirstTap, { once: true });
    return () => document.removeEventListener("pointerdown", onFirstTap);
  }, [start]);

  useEffect(() => () => audio.current?.pause(), []);

  return { playing, start, toggle };
}
