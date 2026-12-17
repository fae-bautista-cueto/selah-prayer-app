import { useEffect, useMemo, useRef } from "react";
import { APIProvider, Map, AdvancedMarker, useMap } from "@vis.gl/react-google-maps";
import { MarkerClusterer } from "@googlemaps/markerclusterer";
import type { Marker } from "@googlemaps/markerclusterer";
import { Minus, Plus, RotateCcw } from "lucide-react";
import { categoryColor, SELAH_MAP_STYLE } from "@/lib/mapStyle";
import { PrayerWorldMap } from "./PrayerWorldMap";

export type MapPin = {
  id: string;
  lat: number;
  lng: number;
  category?: string | null;
  countryName?: string | null;
};

type Props = {
  pins: MapPin[];
  onSelect: (id: string) => void;
  onSelectCluster?: (info: { country: string; ids: string[]; lat: number; lng: number }) => void;
  selectedCountry?: string | null;
  onSelectCountry?: (country: { name: string; lat: number; lng: number; prayerCount: number } | null) => void;
  apiKey: string;
  placeMode?: boolean;
  onPlace?: (lat: number, lng: number, countryName?: string) => void;
  onCancelPlaceMode?: () => void;
  placedPin?: { lat: number; lng: number; label?: string } | null;
  flyTo?: { lat: number; lng: number; scale?: number; token: number } | null;
};

const DEFAULT_CENTER = { lat: 20, lng: 0 };
const DEFAULT_ZOOM = 2;

function PinDot({ color }: { color: string }) {
  return (
    <div
      className="rounded-full ring-2 ring-white shadow-md transition-transform hover:scale-110"
      style={{ width: 16, height: 16, background: color }}
    />
  );
}

function ClusteredMarkers({ pins, onSelect }: { pins: MapPin[]; onSelect: (id: string) => void }) {
  const map = useMap();
  const markerRefs = useRef<Record<string, Marker>>({});
  const clustererRef = useRef<MarkerClusterer | null>(null);

  useEffect(() => {
    if (!map) return;
    if (!clustererRef.current) {
      clustererRef.current = new MarkerClusterer({ map, markers: [] });
    }
  }, [map]);

  useEffect(() => {
    const clusterer = clustererRef.current;
    if (!clusterer) return;
    const markers = Object.values(markerRefs.current).filter(Boolean) as Marker[];
    clusterer.clearMarkers();
    clusterer.addMarkers(markers);
  }, [pins]);

  return (
    <>
      {pins.map((p) => (
        <AdvancedMarker
          key={p.id}
          position={{ lat: p.lat, lng: p.lng }}
          ref={(m) => {
            if (m) markerRefs.current[p.id] = m as unknown as Marker;
            else delete markerRefs.current[p.id];
          }}
          onClick={() => onSelect(p.id)}
        >
          <PinDot color={categoryColor(p.category)} />
        </AdvancedMarker>
      ))}
    </>
  );
}

function GoogleMapTouchControls() {
  const map = useMap();

  function adjustZoom(delta: number) {
    if (!map) return;
    const current = map.getZoom() ?? DEFAULT_ZOOM;
    const next = Math.max(2, Math.min(16, current + delta));
    map.setZoom(next);
  }

  function resetView() {
    if (!map) return;
    map.panTo(DEFAULT_CENTER);
    map.setZoom(DEFAULT_ZOOM);
  }

  return (
    <div
      className="pointer-events-auto absolute bottom-3 right-3 z-10 flex flex-col overflow-hidden rounded-2xl border border-border bg-card/95 shadow-soft backdrop-blur-md divide-y divide-border"
      role="group"
      aria-label="Map zoom controls"
    >
      <button
        type="button"
        onClick={() => adjustZoom(1)}
        aria-label="Zoom in"
        className="flex h-10 w-10 items-center justify-center text-foreground transition hover:bg-accent active:scale-95"
      >
        <Plus className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => adjustZoom(-1)}
        aria-label="Zoom out"
        className="flex h-10 w-10 items-center justify-center text-foreground transition hover:bg-accent active:scale-95"
      >
        <Minus className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={resetView}
        aria-label="Reset map view"
        className="flex h-10 w-10 items-center justify-center text-foreground transition hover:bg-accent active:scale-95"
      >
        <RotateCcw className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export function PrayerGoogleMap({
  pins,
  onSelect,
  onSelectCluster,
  selectedCountry,
  onSelectCountry,
  apiKey,
  placeMode = false,
  onPlace,
  onCancelPlaceMode,
  placedPin,
  flyTo,
}: Props) {
  const mapId = "selah-prayer-map";
  const center = useMemo(() => DEFAULT_CENTER, []);

  // Fallback: interactive zoom/pan world map when no Google key is configured.
  if (!apiKey) {
    return (
      <div className="w-full">
        <PrayerWorldMap
          pins={pins}
          onSelect={onSelect}
          onSelectCluster={onSelectCluster}
          selectedCountry={selectedCountry}
          onSelectCountry={onSelectCountry}
          placeMode={placeMode}
          onPlace={onPlace}
          onCancelPlaceMode={onCancelPlaceMode}
          placedPin={placedPin}
          flyTo={flyTo}
        />
      </div>
    );
  }

  return (
    <div className="relative min-h-[280px] sm:min-h-[360px] aspect-[4/3] sm:aspect-[16/9] w-full rounded-2xl overflow-hidden">
      <APIProvider apiKey={apiKey}>
        <Map
          mapId={mapId}
          defaultCenter={center}
          defaultZoom={DEFAULT_ZOOM}
          minZoom={2}
          gestureHandling="greedy"
          disableDefaultUI
          styles={SELAH_MAP_STYLE as never}
          className="w-full h-full"
          onClick={(e) => {
            if (!placeMode || !onPlace) return;
            const ll = e.detail.latLng;
            if (ll) onPlace(Math.round(ll.lat * 100) / 100, Math.round(ll.lng * 100) / 100);
          }}
        >
          <ClusteredMarkers pins={pins} onSelect={onSelect} />
          {placedPin && (
            <AdvancedMarker position={{ lat: placedPin.lat, lng: placedPin.lng }}>
              <div
                className="rounded-full ring-2 ring-white shadow-md animate-selah-pulse"
                style={{ width: 18, height: 18, background: "var(--success)" }}
                title={placedPin.label || "Your prayer pin"}
              />
            </AdvancedMarker>
          )}
          <GoogleMapTouchControls />
        </Map>
      </APIProvider>
    </div>
  );
}
