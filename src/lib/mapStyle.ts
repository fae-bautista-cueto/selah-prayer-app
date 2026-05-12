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

export const CATEGORY_COLORS: Record<string, string> = {
  Anxiety: "#a78bfa",   // soft purple
  Family: "#f59e0b",    // warm orange
  Faith: "#14b8a6",     // teal
  Healing: "#22c55e",   // green
  Provision: "#3b82f6", // blue
  Direction: "#6366f1", // indigo
};

export function categoryColor(cat?: string | null): string {
  if (!cat) return "#94a3b8";
  return CATEGORY_COLORS[cat] ?? "#94a3b8";
}
