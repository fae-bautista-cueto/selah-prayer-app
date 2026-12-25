// Soft warm-gray Selah map style with calm, visible roads & neighborhoods when zoomed in.
// Typed loosely to avoid pulling @types/google.maps into the bundle.
export const SELAH_MAP_STYLE: Array<Record<string, unknown>> = [
  { elementType: "geometry", stylers: [{ color: "#efe9e1" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#6f655a" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#f6f1eb" }] },
  { featureType: "administrative", elementType: "geometry", stylers: [{ color: "#d9cfc2" }] },
  { featureType: "administrative.country", elementType: "labels.text.fill", stylers: [{ color: "#7d7163" }] },
  { featureType: "administrative.locality", elementType: "labels.text.fill", stylers: [{ color: "#5e544a" }] },
  { featureType: "administrative.neighborhood", elementType: "labels.text.fill", stylers: [{ color: "#84786b" }] },
  { featureType: "poi.business", stylers: [{ visibility: "off" }] },
  { featureType: "poi.park", elementType: "geometry", stylers: [{ color: "#dfe5d8" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#faf6f0" }] },
  { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#dfd6c9" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#e8dfd2" }] },
  { featureType: "road.highway", elementType: "geometry.stroke", stylers: [{ color: "#d4c8b8" }] },
  { featureType: "road.local", elementType: "labels.text.fill", stylers: [{ color: "#8d8174" }] },
  { featureType: "landscape", elementType: "geometry", stylers: [{ color: "#ece4d8" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#cfd9dc" }] },
  { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#818e92" }] },
];

// Darker, saturated tones so small white-text chips remain readable.
export const CATEGORY_COLORS: Record<string, string> = {
  Anxiety: "#7c3aed",   // purple
  Family: "#c2410c",    // burnt orange
  Faith: "#0f766e",     // deep teal
  Healing: "#15803d",   // deep green
  Provision: "#1d4ed8", // deep blue
  Direction: "#4338ca", // deep indigo
};

export function categoryColor(cat?: string | null): string {
  if (!cat) return "#475569";
  return CATEGORY_COLORS[cat] ?? "#475569";
}

/**
 * Fuzzes exact coordinates into an approximate city/area location (~1.5–2.5 km)
 * so public prayer pins never reveal a person's exact street or home address.
 */
export function fuzzApproximateCoords(lat: number, lng: number): { lat: number; lng: number } {
  const safeLat = Math.max(-85, Math.min(85, lat));
  const safeLng = Math.max(-180, Math.min(180, lng));

  // Snap to a ~0.02° (~2.2 km) coarse grid with a slight deterministic offset
  // so repeated saves don't leak exact position while keeping nearby pins natural.
  const gridStep = 0.02;
  const snappedLat = Math.round(safeLat / gridStep) * gridStep;
  const snappedLng = Math.round(safeLng / gridStep) * gridStep;

  // Deterministic gentle jitter within ±0.008° (~900m) based on snapped cell
  const seed = Math.sin(snappedLat * 12.9898 + snappedLng * 78.233) * 43758.5453;
  const fracA = seed - Math.floor(seed);
  const seedB = Math.sin(snappedLat * 39.346 + snappedLng * 11.135) * 24634.6345;
  const fracB = seedB - Math.floor(seedB);

  const jitterLat = (fracA - 0.5) * 0.014;
  const jitterLng = (fracB - 0.5) * 0.014;

  const approxLat = Math.max(-85, Math.min(85, snappedLat + jitterLat));
  const approxLng = Math.max(-180, Math.min(180, snappedLng + jitterLng));

  return {
    lat: Math.round(approxLat * 100) / 100,
    lng: Math.round(approxLng * 100) / 100,
  };
}
