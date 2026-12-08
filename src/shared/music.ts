/** The background songs. Files live in R2 under `music/<file>`; upload them with `npm run music:upload`. */
export const TRACKS = [
  { id: "appreciation", title: "Appreciation", file: "appreciation.mp3" },
  { id: "merciful-god", title: "Merciful God", file: "merciful-god.mp3" },
] as const;

export type TrackId = (typeof TRACKS)[number]["id"];

export function musicUrl(id: TrackId): string {
  return `/api/music/${id}`;
}
