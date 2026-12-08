export type MapApp = "google" | "apple";
export type NavigationLink = { app: MapApp; label: string; url: string };

function coordinates(latitude: number, longitude: number): string {
  return `${latitude.toFixed(6)},${longitude.toFixed(6)}`;
}

export function mapAppUrl(app: MapApp, latitude: number, longitude: number): string {
  const point = coordinates(latitude, longitude);
  switch (app) {
    case "google":
      return `https://www.google.com/maps/dir/?api=1&destination=${point}`;
    case "apple":
      return `https://maps.apple.com/?daddr=${point}`;
  }
}

const APPS: { app: MapApp; label: string }[] = [
  { app: "google", label: "Google Maps" },
  { app: "apple", label: "Apple Maps" },
];

/** Directions to a place: Google Maps first, then Apple Maps, on every device. */
export function navigationLinks(latitude: number, longitude: number): NavigationLink[] {
  return APPS.map(({ app, label }) => ({ app, label, url: mapAppUrl(app, latitude, longitude) }));
}
