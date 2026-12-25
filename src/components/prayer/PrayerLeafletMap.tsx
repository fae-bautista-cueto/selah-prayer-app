import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type Leaflet from "leaflet";
import { Crosshair, MapPin, Minus, Plus, RotateCcw, Sparkles, X } from "lucide-react";
import { categoryColor, fuzzApproximateCoords } from "@/lib/mapStyle";
import { guessCountry } from "@/lib/regions";
import { cn } from "@/lib/utils";
import { WORLD_REGIONS, countryAtLatLng, type MapRegionPreset } from "./PrayerWorldMap";

export type MapPin = {
  id: string;
  lat: number;
  lng: number;
  category?: string | null;
  countryName?: string | null;
};

export type MapFlyTo = {
  lat: number;
  lng: number;
  scale?: number;
  zoom?: number;
  token: number;
};

type Props = {
  pins: MapPin[];
  onSelect: (id: string) => void;
  onSelectCluster?: (info: { country: string; ids: string[]; lat: number; lng: number }) => void;
  selectedCountry?: string | null;
  onSelectCountry?: (
    country: { name: string; lat: number; lng: number; prayerCount: number } | null,
  ) => void;
  placeMode?: boolean;
  onPlace?: (lat: number, lng: number, countryName?: string) => void;
  onCancelPlaceMode?: () => void;
  placedPin?: { lat: number; lng: number; label?: string } | null;
  flyTo?: MapFlyTo | null;
};

const CARTO_POSITRON_TILES = "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png";
const DEFAULT_CENTER: [number, number] = [20, 0];
const DEFAULT_ZOOM = 2;
const MIN_ZOOM = 2;
const MAX_ZOOM = 19;
const CLUSTER_RADIUS_PX = 48;

const REGION_ZOOM: Record<string, number> = {
  world: 2,
  americas: 3,
  europe: 4,
  africa: 4,
  mideast: 5,
  asia: 4,
  oceania: 4,
};

function scaleToLeafletZoom(scale?: number, explicitZoom?: number): number {
  if (typeof explicitZoom === "number" && Number.isFinite(explicitZoom)) {
    return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, explicitZoom));
  }
  if (!scale || scale <= 1.1) return DEFAULT_ZOOM;
  if (scale < 2.4) return 4;
  if (scale < 3.4) return 6;
  if (scale < 4.8) return 10;
  return 13;
}

function zoomLevelLabel(zoom: number): string {
  if (zoom >= 15) return "Street";
  if (zoom >= 11) return "City";
  if (zoom >= 6) return "Region";
  if (zoom >= 4) return "Continent";
  return "World";
}

function createPinElement(color: string, label: string): HTMLDivElement {
  const wrapper = document.createElement("div");
  wrapper.style.position = "relative";
  wrapper.style.width = "28px";
  wrapper.style.height = "28px";
  wrapper.style.display = "flex";
  wrapper.style.alignItems = "center";
  wrapper.style.justifyContent = "center";
  wrapper.style.cursor = "pointer";
  wrapper.title = label;

  const halo = document.createElement("span");
  halo.className = "animate-selah-pulse";
  halo.style.position = "absolute";
  halo.style.inset = "0";
  halo.style.borderRadius = "9999px";
  halo.style.background = color;
  halo.style.opacity = "0.28";
  halo.style.pointerEvents = "none";

  const dot = document.createElement("span");
  dot.style.position = "relative";
  dot.style.display = "block";
  dot.style.width = "16px";
  dot.style.height = "16px";
  dot.style.borderRadius = "9999px";
  dot.style.background = color;
  dot.style.border = "2px solid #ffffff";
  dot.style.boxShadow = "0 3px 10px rgba(15, 23, 42, 0.22)";

  wrapper.appendChild(halo);
  wrapper.appendChild(dot);
  return wrapper;
}

function createClusterElement(count: number): HTMLDivElement {
  const size = count >= 20 ? 44 : count >= 5 ? 38 : 34;

  const wrapper = document.createElement("div");
  wrapper.style.position = "relative";
  wrapper.style.width = `${size}px`;
  wrapper.style.height = `${size}px`;
  wrapper.style.display = "flex";
  wrapper.style.alignItems = "center";
  wrapper.style.justifyContent = "center";
  wrapper.style.cursor = "pointer";
  wrapper.title = `${count} prayers in this area`;

  const halo = document.createElement("span");
  halo.className = "animate-selah-pulse";
  halo.style.position = "absolute";
  halo.style.inset = "-5px";
  halo.style.borderRadius = "9999px";
  halo.style.background = "rgba(15, 118, 110, 0.24)";
  halo.style.pointerEvents = "none";

  const badge = document.createElement("span");
  badge.style.position = "relative";
  badge.style.display = "flex";
  badge.style.alignItems = "center";
  badge.style.justifyContent = "center";
  badge.style.width = `${size}px`;
  badge.style.height = `${size}px`;
  badge.style.borderRadius = "9999px";
  badge.style.background = "#0f766e";
  badge.style.border = "2.5px solid #ffffff";
  badge.style.boxShadow = "0 4px 14px rgba(15, 23, 42, 0.22)";
  badge.style.color = "#ffffff";
  badge.style.fontFamily = "'Plus Jakarta Sans', system-ui, sans-serif";
  badge.style.fontSize = count >= 100 ? "11px" : "12px";
  badge.style.fontWeight = "700";
  badge.style.fontVariantNumeric = "tabular-nums";
  badge.textContent = count > 99 ? "99+" : String(count);

  wrapper.appendChild(halo);
  wrapper.appendChild(badge);
  return wrapper;
}

function createPlacedPinElement(label: string): HTMLDivElement {
  const wrapper = document.createElement("div");
  wrapper.style.position = "relative";
  wrapper.style.width = "32px";
  wrapper.style.height = "32px";
  wrapper.style.display = "flex";
  wrapper.style.alignItems = "center";
  wrapper.style.justifyContent = "center";
  wrapper.title = label;

  const halo = document.createElement("span");
  halo.className = "animate-selah-pulse";
  halo.style.position = "absolute";
  halo.style.inset = "0";
  halo.style.borderRadius = "9999px";
  halo.style.background = "var(--success)";
  halo.style.opacity = "0.35";
  halo.style.pointerEvents = "none";

  const dot = document.createElement("span");
  dot.style.position = "relative";
  dot.style.display = "block";
  dot.style.width = "16px";
  dot.style.height = "16px";
  dot.style.borderRadius = "9999px";
  dot.style.background = "var(--success)";
  dot.style.border = "2.5px solid #ffffff";
  dot.style.boxShadow = "0 3px 10px rgba(15, 23, 42, 0.24)";

  wrapper.appendChild(halo);
  wrapper.appendChild(dot);
  return wrapper;
}

type PinCluster = {
  pins: MapPin[];
  lat: number;
  lng: number;
};

function buildClustersForZoom(
  pins: MapPin[],
  map: Leaflet.Map,
  zoom: number,
): PinCluster[] {
  // At deep neighborhood/street zoom, show individual glowing prayer pins directly
  if (zoom >= 15) {
    return pins.map((p) => ({ pins: [p], lat: p.lat, lng: p.lng }));
  }

  const buckets: Array<{ cx: number; cy: number; pins: MapPin[] }> = [];
  for (const pin of pins) {
    const pt = map.project([pin.lat, pin.lng], zoom);
    let matched: (typeof buckets)[number] | null = null;
    for (const bucket of buckets) {
      const dx = pt.x - bucket.cx;
      const dy = pt.y - bucket.cy;
      if (dx * dx + dy * dy <= CLUSTER_RADIUS_PX * CLUSTER_RADIUS_PX) {
        matched = bucket;
        break;
      }
    }
    if (matched) {
      const n = matched.pins.length;
      matched.cx = (matched.cx * n + pt.x) / (n + 1);
      matched.cy = (matched.cy * n + pt.y) / (n + 1);
      matched.pins.push(pin);
    } else {
      buckets.push({ cx: pt.x, cy: pt.y, pins: [pin] });
    }
  }

  return buckets.map((bucket) => {
    let latSum = 0;
    let lngSum = 0;
    for (const p of bucket.pins) {
      latSum += p.lat;
      lngSum += p.lng;
    }
    return {
      pins: bucket.pins,
      lat: latSum / bucket.pins.length,
      lng: lngSum / bucket.pins.length,
    };
  });
}

export function PrayerLeafletMap({
  pins,
  onSelect,
  onSelectCluster,
  selectedCountry = null,
  onSelectCountry,
  placeMode = false,
  onPlace,
  onCancelPlaceMode,
  placedPin,
  flyTo,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const leafletRef = useRef<typeof Leaflet | null>(null);
  const mapRef = useRef<Leaflet.Map | null>(null);
  const markersLayerRef = useRef<Leaflet.LayerGroup | null>(null);
  const placedLayerRef = useRef<Leaflet.LayerGroup | null>(null);

  const [mapReady, setMapReady] = useState(false);
  const [activeRegionId, setActiveRegionId] = useState<string>("world");
  const [currentZoom, setCurrentZoom] = useState<number>(DEFAULT_ZOOM);

  const placeModeRef = useRef(placeMode);
  placeModeRef.current = placeMode;
  const onPlaceRef = useRef(onPlace);
  onPlaceRef.current = onPlace;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onSelectClusterRef = useRef(onSelectCluster);
  onSelectClusterRef.current = onSelectCluster;
  const onSelectCountryRef = useRef(onSelectCountry);
  onSelectCountryRef.current = onSelectCountry;

  const prayerCountsByCountry = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const p of pins) {
      const name = p.countryName || "Around the world";
      counts[name] = (counts[name] ?? 0) + 1;
    }
    return counts;
  }, [pins]);

  const prayerCountsRef = useRef(prayerCountsByCountry);
  prayerCountsRef.current = prayerCountsByCountry;

  // Initialize Leaflet map once on client (SSR-safe dynamic import)
  useEffect(() => {
    let cancelled = false;
    let instance: Leaflet.Map | null = null;

    async function initMap() {
      if (!containerRef.current) return;
      const L = (await import("leaflet")).default;
      if (cancelled || !containerRef.current) return;

      leafletRef.current = L;

      const map = L.map(containerRef.current, {
        center: DEFAULT_CENTER,
        zoom: DEFAULT_ZOOM,
        minZoom: MIN_ZOOM,
        maxZoom: MAX_ZOOM,
        zoomControl: false,
        attributionControl: false,
        worldCopyJump: true,
        maxBounds: [
          [-85, -180],
          [85, 180],
        ],
        maxBoundsViscosity: 0.75,
      });

      L.tileLayer(CARTO_POSITRON_TILES, {
        subdomains: "abcd",
        minZoom: MIN_ZOOM,
        maxZoom: MAX_ZOOM,
        maxNativeZoom: MAX_ZOOM,
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions" target="_blank" rel="noopener noreferrer">CARTO</a>',
      }).addTo(map);

      L.control.attribution({ position: "bottomleft", prefix: false }).addTo(map);

      const markersLayer = L.layerGroup().addTo(map);
      const placedLayer = L.layerGroup().addTo(map);

      map.on("zoomend", () => {
        setCurrentZoom(map.getZoom());
      });

      map.on("click", (e: Leaflet.LeafletMouseEvent) => {
        const { lat, lng } = e.latlng;
        // Wrap longitude into [-180, 180]
        const normLng = ((((lng + 180) % 360) + 360) % 360) - 180;

        if (placeModeRef.current && onPlaceRef.current) {
          const approx = fuzzApproximateCoords(lat, normLng);
          const countryLabel =
            countryAtLatLng(approx.lat, approx.lng) ?? guessCountry(approx.lat, approx.lng);
          onPlaceRef.current(approx.lat, approx.lng, countryLabel);
          return;
        }

        // Explore mode: smoothly zoom down through country -> city -> neighborhood -> street
        const z = map.getZoom();
        const nextZoom =
          z < 5 ? 6 : z < 9 ? 10 : z < 13 ? 14 : Math.min(17, z + 2);
        setActiveRegionId("");
        map.flyTo([lat, normLng], nextZoom, { duration: 0.65 });

        const tappedCountry = countryAtLatLng(lat, normLng);
        if (tappedCountry && onSelectCountryRef.current) {
          onSelectCountryRef.current({
            name: tappedCountry,
            lat: Math.round(lat * 100) / 100,
            lng: Math.round(normLng * 100) / 100,
            prayerCount: prayerCountsRef.current[tappedCountry] ?? 0,
          });
        }
      });

      instance = map;
      mapRef.current = map;
      markersLayerRef.current = markersLayer;
      placedLayerRef.current = placedLayer;
      setMapReady(true);
    }

    void initMap();

    return () => {
      cancelled = true;
      setMapReady(false);
      markersLayerRef.current = null;
      placedLayerRef.current = null;
      mapRef.current = null;
      if (instance) {
        instance.remove();
      }
    };
  }, []);

  // Render glowing Selah pins and clusters whenever pins or zoom change
  const renderMarkers = useCallback(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!L || !map || !layer) return;

    layer.clearLayers();
    if (pins.length === 0) return;

    const zoom = map.getZoom();
    const clusters = buildClustersForZoom(pins, map, zoom);

    for (const cluster of clusters) {
      if (cluster.pins.length === 1) {
        const p = cluster.pins[0];
        const color = categoryColor(p.category);
        const label = p.countryName ? `Prayer from ${p.countryName}` : "Prayer pin";
        const icon = L.divIcon({
          className: "selah-leaflet-pin",
          html: createPinElement(color, label),
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        });

        const marker = L.marker([p.lat, p.lng], { icon, keyboard: true });
        marker.on("click", (ev) => {
          L.DomEvent.stopPropagation(ev);
          onSelectRef.current(p.id);
        });
        marker.addTo(layer);
      } else {
        const count = cluster.pins.length;
        const size = count >= 20 ? 44 : count >= 5 ? 38 : 34;
        const icon = L.divIcon({
          className: "selah-leaflet-cluster",
          html: createClusterElement(count),
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
        });

        const marker = L.marker([cluster.lat, cluster.lng], {
          icon,
          zIndexOffset: 500 + count,
          keyboard: true,
        });

        marker.on("click", (ev) => {
          L.DomEvent.stopPropagation(ev);
          const bounds = L.latLngBounds(
            cluster.pins.map((p) => [p.lat, p.lng] as [number, number]),
          );
          const isTight =
            bounds.getNorthEast().distanceTo(bounds.getSouthWest()) < 150;

          if (!isTight && map.getZoom() < 15) {
            map.flyToBounds(bounds, { padding: [56, 56], maxZoom: 16, duration: 0.65 });
          } else {
            map.flyTo([cluster.lat, cluster.lng], Math.min(MAX_ZOOM, map.getZoom() + 2), {
              duration: 0.55,
            });
          }

          const countryCounts: Record<string, number> = {};
          const ids: string[] = [];
          for (const p of cluster.pins) {
            ids.push(p.id);
            const c = p.countryName || "Around the world";
            countryCounts[c] = (countryCounts[c] ?? 0) + 1;
          }
          const topCountry = Object.entries(countryCounts).sort((a, b) => b[1] - a[1])[0]?.[0];
          if (topCountry && onSelectClusterRef.current) {
            onSelectClusterRef.current({
              country: topCountry,
              ids,
              lat: cluster.lat,
              lng: cluster.lng,
            });
          }
        });

        marker.addTo(layer);
      }
    }
  }, [pins]);

  useEffect(() => {
    if (!mapReady) return;
    renderMarkers();
  }, [mapReady, pins, currentZoom, renderMarkers]);

  // Render the user's placed approximate prayer pin preview
  useEffect(() => {
    const L = leafletRef.current;
    const layer = placedLayerRef.current;
    if (!mapReady || !L || !layer) return;

    layer.clearLayers();
    if (!placedPin) return;

    const label = placedPin.label ? `Approximate area: ${placedPin.label}` : "Your prayer area";
    const icon = L.divIcon({
      className: "selah-leaflet-placed-pin",
      html: createPlacedPinElement(label),
      iconSize: [32, 32],
      iconAnchor: [16, 16],
    });
    L.marker([placedPin.lat, placedPin.lng], {
      icon,
      interactive: false,
      zIndexOffset: 1000,
    }).addTo(layer);
  }, [mapReady, placedPin]);

  // Sync external flyTo requests (Active Regions chips, LocationPickerSheet, Use my location)
  const flyLat = flyTo?.lat;
  const flyLng = flyTo?.lng;
  const flyScale = flyTo?.scale;
  const flyZoom = flyTo?.zoom;
  const flyToken = flyTo?.token;

  useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map || flyToken == null || flyLat == null || flyLng == null) return;
    const targetZoom = scaleToLeafletZoom(flyScale, flyZoom);
    map.flyTo([flyLat, flyLng], targetZoom, { duration: 0.75 });
    setActiveRegionId(targetZoom <= DEFAULT_ZOOM ? "world" : "");
  }, [mapReady, flyLat, flyLng, flyScale, flyZoom, flyToken]);

  function handleSelectRegion(region: MapRegionPreset) {
    setActiveRegionId(region.id);
    const targetZoom = REGION_ZOOM[region.id] ?? 4;
    mapRef.current?.flyTo([region.lat, region.lng], targetZoom, { duration: 0.75 });
    if (region.id === "world") {
      onSelectCountry?.(null);
    }
  }

  function handleZoomDelta(delta: number) {
    const map = mapRef.current;
    if (!map) return;
    const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, map.getZoom() + delta));
    map.setZoom(next);
  }

  function handleResetView() {
    setActiveRegionId("world");
    mapRef.current?.flyTo(DEFAULT_CENTER, DEFAULT_ZOOM, { duration: 0.65 });
    onSelectCountry?.(null);
  }

  const isZoomed = currentZoom > DEFAULT_ZOOM;
  const selectedCount = selectedCountry ? (prayerCountsByCountry[selectedCountry] ?? 0) : 0;

  return (
    <div className="w-full space-y-2.5">
      {/* Region quick-jump strip — smoothly flies real map tiles to any continent or World */}
      <div
        className="flex items-center gap-1.5 overflow-x-auto pb-0.5 -mx-1 px-1 no-scrollbar"
        role="group"
        aria-label="Jump to world region"
      >
        {WORLD_REGIONS.map((region) => {
          const active = activeRegionId === region.id;
          return (
            <button
              key={region.id}
              type="button"
              onClick={() => handleSelectRegion(region)}
              aria-pressed={active}
              className={cn(
                "inline-flex min-h-9 shrink-0 items-center whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium transition-all active:scale-[0.97]",
                active
                  ? "bg-primary text-primary-foreground shadow-2xs"
                  : "border border-border/80 bg-background/80 text-muted-foreground hover:border-primary/40 hover:text-foreground",
              )}
            >
              {region.label}
            </button>
          );
        })}
      </div>

      {/* Detailed Zoomable Leaflet + CartoDB Positron Canvas (isolated stacking context) */}
      <div
        className={cn(
          "relative isolate h-[360px] sm:h-[440px] md:h-[500px] w-full overflow-hidden rounded-2xl border transition-colors bg-[#f4f1ec]",
          placeMode
            ? "border-primary/50 ring-2 ring-primary/20"
            : "border-border/70",
        )}
      >
        <div
          ref={containerRef}
          className={cn(
            "h-full w-full z-0",
            placeMode && "[&_.leaflet-grab]:!cursor-crosshair [&_.leaflet-interactive]:!cursor-crosshair",
          )}
          aria-label="Interactive zoomable world prayer map"
        />

        {/* Top-left live overlay: Place mode banner OR focused country pill */}
        {placeMode ? (
          <div className="pointer-events-auto absolute left-2.5 right-2.5 top-2.5 z-[500] flex items-center justify-between gap-2 rounded-2xl border border-primary/40 bg-background/95 px-3.5 py-2 text-xs shadow-md backdrop-blur-md">
            <span className="flex min-w-0 items-center gap-2 font-medium text-foreground">
              <Crosshair className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <span className="truncate">
                Zoom to your city or area, then tap to drop an approximate pin (exact street is never shared)
              </span>
            </span>
            {onCancelPlaceMode && (
              <button
                type="button"
                onClick={onCancelPlaceMode}
                className="shrink-0 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                Cancel
              </button>
            )}
          </div>
        ) : selectedCountry ? (
          <div className="pointer-events-auto absolute left-2.5 top-2.5 z-[500] flex max-w-[calc(100%-5.5rem)] items-center gap-2 rounded-full border border-border/90 bg-background/95 px-3 py-1.5 text-xs text-foreground shadow-soft backdrop-blur-md">
            {selectedCount > 0 ? (
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-prayer" aria-hidden="true" />
            ) : (
              <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
            )}
            <span className="truncate font-medium">
              {selectedCountry}
              {selectedCount > 0
                ? ` · ${selectedCount} ${selectedCount === 1 ? "prayer" : "prayers"}`
                : " · Tap again to zoom closer"}
            </span>
            <button
              type="button"
              onClick={handleResetView}
              aria-label="Clear selected country"
              className="shrink-0 rounded-full p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ) : null}

        {/* Touch-friendly Zoom In / Zoom Out / Reset Controls */}
        <div
          className="pointer-events-auto absolute bottom-3 right-3 z-[500] flex flex-col items-center gap-1.5"
          role="group"
          aria-label="Map zoom controls"
        >
          {isZoomed && (
            <span className="rounded-full border border-border/90 bg-background/95 px-2.5 py-0.5 text-[10px] font-medium text-foreground shadow-2xs backdrop-blur-md">
              {zoomLevelLabel(currentZoom)}
            </span>
          )}
          <div className="flex flex-col overflow-hidden rounded-2xl border border-border/90 bg-background/95 shadow-soft backdrop-blur-md divide-y divide-border">
            <button
              type="button"
              onClick={() => handleZoomDelta(2)}
              disabled={currentZoom >= MAX_ZOOM}
              aria-label="Zoom in"
              className="flex h-11 w-11 items-center justify-center text-foreground transition hover:bg-accent active:scale-95 disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => handleZoomDelta(-2)}
              disabled={currentZoom <= MIN_ZOOM}
              aria-label="Zoom out"
              className="flex h-11 w-11 items-center justify-center text-foreground transition hover:bg-accent active:scale-95 disabled:opacity-40"
            >
              <Minus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleResetView}
              disabled={!isZoomed && !selectedCountry}
              aria-label="Reset map view"
              className="flex h-11 w-11 items-center justify-center text-foreground transition hover:bg-accent active:scale-95 disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      <p className="text-center text-xs text-muted-foreground">
        {placeMode
          ? "Zoom down to your city or neighborhood to drop a pin — public pins are automatically fuzzed to an approximate area."
          : "Tap anywhere or pinch to zoom down to city and street level · tap glowing dots to read prayers."}
      </p>
    </div>
  );
}
