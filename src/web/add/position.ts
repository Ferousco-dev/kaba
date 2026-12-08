import { Problem } from "../api.ts";

export type Position = { latitude: number; longitude: number; accuracy: number };

const MESSAGES: Record<number, string> = {
  1: "Turn on location for this site.",
  2: "Couldn't find you. Try again outside.",
  3: "Location took too long. Try again.",
};

function ask(options: PositionOptions): Promise<Position> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy }),
      reject,
      options,
    );
  });
}

/**
 * Asks for a precise fix first. Laptops and phones indoors often can't give one in time, so
 * if that fails for any reason other than a "no", we accept a rougher, recent position.
 */
export async function currentPosition(options: { fresh: boolean }): Promise<Position> {
  if (!window.isSecureContext) throw new Problem("Location needs an https link.", "insecure");
  if (!("geolocation" in navigator)) throw new Problem("This browser can't share location.", "no_geolocation");
  try {
    return await ask({ enableHighAccuracy: true, timeout: 10_000, maximumAge: options.fresh ? 0 : 60_000 });
  } catch (first) {
    const code = first instanceof GeolocationPositionError ? first.code : 2;
    if (code === 1) throw new Problem(MESSAGES[1] ?? "", "geolocation");
    try {
      return await ask({ enableHighAccuracy: false, timeout: 15_000, maximumAge: 300_000 });
    } catch (second) {
      const again = second instanceof GeolocationPositionError ? second.code : 2;
      throw new Problem(MESSAGES[again] ?? MESSAGES[2] ?? "", "geolocation");
    }
  }
}

/** True only when the visitor already said yes, so we never pop a prompt on page load. */
export async function locationAlreadyAllowed(): Promise<boolean> {
  try {
    return (await navigator.permissions.query({ name: "geolocation" })).state === "granted";
  } catch {
    return false;
  }
}
