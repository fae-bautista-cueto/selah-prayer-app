import { useEffect, useMemo, useRef } from "react";
import { APIProvider, Map, AdvancedMarker, useMap } from "@vis.gl/react-google-maps";
import { MarkerClusterer } from "@googlemaps/markerclusterer";
import type { Marker } from "@googlemaps/markerclusterer";
import { categoryColor, SELAH_MAP_STYLE } from "@/lib/mapStyle";

export type MapPin = {
  id: string;
  lat: number;
  lng: number;
  category?: string | null;
};

type Props = {
  pins: MapPin[];
  onSelect: (id: string) => void;
  apiKey: string;
};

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

export function PrayerGoogleMap({ pins, onSelect, apiKey }: Props) {
  const mapId = "selah-prayer-map";
  const center = useMemo(() => ({ lat: 20, lng: 0 }), []);

  if (!apiKey) {
    return (
      <div className="aspect-[16/9] w-full rounded-2xl bg-muted/50 flex items-center justify-center text-center p-6">
        <div className="text-sm text-muted-foreground">
          <p className="font-medium text-foreground">Google Maps key missing</p>
          <p className="mt-1">Add <code className="px-1 rounded bg-background">VITE_GOOGLE_MAPS_API_KEY</code> in your project env to enable the world map.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="aspect-[16/9] w-full rounded-2xl overflow-hidden">
      <APIProvider apiKey={apiKey}>
        <Map
          mapId={mapId}
          defaultCenter={center}
          defaultZoom={2}
          minZoom={2}
          gestureHandling="greedy"
          disableDefaultUI
          styles={SELAH_MAP_STYLE as never}
          className="w-full h-full"
        >
          <ClusteredMarkers pins={pins} onSelect={onSelect} />
        </Map>
      </APIProvider>
    </div>
  );
}
