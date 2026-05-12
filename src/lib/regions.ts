// Region presets and lightweight country lookup for Prayer Map.
// All coords are approximate centers — good enough for a regional pin.

export type Region = { code: string; name: string; lat: number; lng: number };

export const REGIONS: Region[] = [
  { code: "US", name: "United States", lat: 39.5, lng: -98.35 },
  { code: "CA", name: "Canada", lat: 56.13, lng: -106.35 },
  { code: "MX", name: "Mexico", lat: 23.63, lng: -102.55 },
  { code: "BR", name: "Brazil", lat: -14.24, lng: -51.93 },
  { code: "AR", name: "Argentina", lat: -38.42, lng: -63.62 },
  { code: "CO", name: "Colombia", lat: 4.57, lng: -74.3 },
  { code: "GB", name: "United Kingdom", lat: 54.0, lng: -2.0 },
  { code: "IE", name: "Ireland", lat: 53.14, lng: -7.69 },
  { code: "FR", name: "France", lat: 46.23, lng: 2.21 },
  { code: "DE", name: "Germany", lat: 51.17, lng: 10.45 },
  { code: "ES", name: "Spain", lat: 40.46, lng: -3.75 },
  { code: "IT", name: "Italy", lat: 41.87, lng: 12.57 },
  { code: "NL", name: "Netherlands", lat: 52.13, lng: 5.29 },
  { code: "PL", name: "Poland", lat: 51.92, lng: 19.15 },
  { code: "NG", name: "Nigeria", lat: 9.08, lng: 8.68 },
  { code: "KE", name: "Kenya", lat: -0.02, lng: 37.91 },
  { code: "ZA", name: "South Africa", lat: -30.56, lng: 22.94 },
  { code: "EG", name: "Egypt", lat: 26.82, lng: 30.8 },
  { code: "ET", name: "Ethiopia", lat: 9.15, lng: 40.49 },
  { code: "GH", name: "Ghana", lat: 7.95, lng: -1.02 },
  { code: "IN", name: "India", lat: 20.59, lng: 78.96 },
  { code: "PH", name: "Philippines", lat: 12.88, lng: 121.77 },
  { code: "ID", name: "Indonesia", lat: -0.79, lng: 113.92 },
  { code: "KR", name: "South Korea", lat: 35.91, lng: 127.77 },
  { code: "JP", name: "Japan", lat: 36.2, lng: 138.25 },
  { code: "CN", name: "China", lat: 35.86, lng: 104.2 },
  { code: "VN", name: "Vietnam", lat: 14.06, lng: 108.28 },
  { code: "PK", name: "Pakistan", lat: 30.38, lng: 69.35 },
  { code: "AE", name: "UAE", lat: 23.42, lng: 53.85 },
  { code: "AU", name: "Australia", lat: -25.27, lng: 133.78 },
  { code: "NZ", name: "New Zealand", lat: -40.9, lng: 174.89 },
];

// Minimal lat/lng → country guess via nearest region center.
// Not authoritative — fine for "prayer from {Country}" labels.
export function guessCountry(lat: number, lng: number): string {
  let best: Region = REGIONS[0];
  let bestD = Infinity;
  for (const r of REGIONS) {
    const dLat = lat - r.lat;
    const dLng = lng - r.lng;
    const d = dLat * dLat + dLng * dLng;
    if (d < bestD) { bestD = d; best = r; }
  }
  return best.name;
}
