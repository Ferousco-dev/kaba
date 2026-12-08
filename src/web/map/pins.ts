/** Twenty pin colours. Each listing always gets the same one, picked from its token. */
export const PIN_COLORS = [
  "#FF3B30",
  "#FF6B3D",
  "#FF9500",
  "#FFC300",
  "#C6E03B",
  "#34C759",
  "#14B88A",
  "#00C2A8",
  "#00B8D9",
  "#4DA3FF",
  "#A4CAFF",
  "#5B6CFF",
  "#7C5CFF",
  "#B05CFF",
  "#E04FD9",
  "#FF4FA3",
  "#FF5C7A",
  "#E11D48",
  "#F2A65A",
  "#8BD3C7",
] as const;

export function pinColor(token: string): string {
  let hash = 0;
  for (let i = 0; i < token.length; i++) hash = (hash * 31 + token.charCodeAt(i)) >>> 0;
  return PIN_COLORS[hash % PIN_COLORS.length] ?? PIN_COLORS[0];
}

export const PIN_WIDTH = 30;
export const PIN_HEIGHT = 40;

/** A classic teardrop map pin. `color` only ever comes from PIN_COLORS. */
export function pinSvg(color: string): string {
  return (
    `<svg width="${PIN_WIDTH}" height="${PIN_HEIGHT}" viewBox="0 0 30 40" aria-hidden="true">` +
    `<path d="M15 1C7.3 1 1 7.1 1 14.7 1 25.2 15 39 15 39s14-13.8 14-24.3C29 7.1 22.7 1 15 1z" fill="${color}" stroke="#04060A" stroke-opacity=".55" stroke-width="1.5"/>` +
    `<circle cx="15" cy="14.5" r="5.2" fill="#fff"/>` +
    `</svg>`
  );
}
