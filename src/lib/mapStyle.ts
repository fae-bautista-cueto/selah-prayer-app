// Soft warm-gray Selah map style. Hides POI/transit/business labels.
// Typed loosely to avoid pulling @types/google.maps into the bundle.
export const SELAH_MAP_STYLE: Array<Record<string, unknown>> = [
  { elementType: "geometry", stylers: [{ color: "#efe9e1" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#7a6f63" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#f5f0ea" }] },
  { featureType: "administrative", elementType: "geometry", stylers: [{ color: "#d9cfc2" }] },
  { featureType: "administrative.country", elementType: "labels.text.fill", stylers: [{ color: "#8a7d6e" }] },
  { featureType: "poi", stylers: [{ visibility: "off" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
  { featureType: "road", stylers: [{ visibility: "off" }] },
  { featureType: "landscape", elementType: "geometry", stylers: [{ color: "#ece4d8" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#cfd9dc" }] },
  { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#8a9598" }] },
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
