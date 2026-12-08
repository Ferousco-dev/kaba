/**
 * Well-known spots on OAU main campus, for share titles like "Plug dey at Senate Building".
 * Positions come from OpenStreetMap (December 2026); halls use their car park or mosque.
 * Roads are left out on purpose: a road is a long line, so "nearest road" misleads.
 */
export const SPOTS: ReadonlyArray<readonly [name: string, latitude: number, longitude: number]> = [
  ["Senate Building", 7.51861, 4.52409],
  ["Oluwasanmi Library", 7.51984, 4.52305],
  ["Oduduwa Hall", 7.5188, 4.52203],
  ["SUB", 7.51785, 4.52137],
  ["Amphi Theatre", 7.51924, 4.52213],
  ["White House", 7.51989, 4.52089],
  ["Main Bowl", 7.5162, 4.52175],
  ["Sports Centre", 7.51525, 4.52095],
  ["Faculty of Arts", 7.51977, 4.52414],
  ["BOOC", 7.51887, 4.52539],
  ["HSLT", 7.51672, 4.525],
  ["Faculty of Law", 7.52094, 4.52237],
  ["Social Sciences", 7.5213, 4.52269],
  ["Faculty of Admin", 7.52053, 4.52231],
  ["1000 Seater", 7.52084, 4.51965],
  ["Architecture", 7.52123, 4.51848],
  ["Faculty of Agriculture", 7.52199, 4.52622],
  ["Ajose", 7.52145, 4.5267],
  ["Central Science Lab", 7.52022, 4.52753],
  ["Faculty of Technology", 7.51786, 4.52831],
  ["Pharmacy", 7.51676, 4.52713],
  ["Spectra", 7.51725, 4.52744],
  ["White Hands", 7.51609, 4.52689],
  ["Natural History Museum", 7.51657, 4.52857],
  ["Postgraduate College", 7.51623, 4.53],
  ["Civil Engineering", 7.52308, 4.52915],
  ["First Bank LT", 7.52179, 4.5239],
  ["Wema Bank", 7.51555, 4.52315],
  ["First Bank", 7.51528, 4.52343],
  ["UBA", 7.51439, 4.5233],
  ["GTBank", 7.51419, 4.52326],
  ["Zenith Bank", 7.51403, 4.52324],
  ["Access Bank", 7.51356, 4.52329],
  ["Moremi Hall", 7.52029, 4.51836],
  ["Fajuyi Hall", 7.51811, 4.51862],
  ["ETF Hall", 7.51878, 4.51469],
  ["New Buka", 7.51691, 4.51391],
  ["Health Centre", 7.52027, 4.51636],
  ["Ogunbanjo Hall", 7.5269, 4.53249],
];

const AT_METRES = 60;
const NEAR_METRES = 350;
const CAMPUS = { south: 7.5, north: 7.54, west: 4.5, east: 4.55 };

function metres(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const x = (lon2 - lon1) * rad * Math.cos(((lat1 + lat2) / 2) * rad);
  const y = (lat2 - lat1) * rad;
  return Math.sqrt(x * x + y * y) * 6_371_000;
}

export type PlugPlace = { lead: string; name: string | null };

/** "Plug dey at" a spot within 60 m, "near" one within 350 m, otherwise "for OAU" or just "here". */
export function plugPlace(latitude: number, longitude: number): PlugPlace {
  let best: { name: string; distance: number } | null = null;
  for (const [name, lat, lon] of SPOTS) {
    const distance = metres(latitude, longitude, lat, lon);
    if (!best || distance < best.distance) best = { name, distance };
  }
  if (best && best.distance <= AT_METRES) return { lead: "Plug dey at", name: best.name };
  if (best && best.distance <= NEAR_METRES) return { lead: "Plug dey near", name: best.name };
  const onCampus = latitude >= CAMPUS.south && latitude <= CAMPUS.north && longitude >= CAMPUS.west && longitude <= CAMPUS.east;
  return onCampus ? { lead: "Plug dey for", name: "OAU" } : { lead: "Plug dey here", name: null };
}

export function plugTitle(latitude: number, longitude: number): string {
  const place = plugPlace(latitude, longitude);
  return place.name ? `${place.lead} ${place.name}` : place.lead;
}
