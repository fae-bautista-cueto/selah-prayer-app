import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { geoEquirectangular, geoPath, geoContains } from "d3-geo";
import { feature } from "topojson-client";
import type { Feature, Geometry } from "geojson";
import worldTopo from "world-atlas/countries-110m.json";
import { Crosshair, MapPin, Minus, Plus, RotateCcw, Sparkles, X } from "lucide-react";
import { categoryColor } from "@/lib/mapStyle";
import { cn } from "@/lib/utils";

export type WorldPin = {
  id: string;
  lat: number;
  lng: number;
  category?: string | null;
  countryName?: string | null;
};

export type MapRegionPreset = {
  id: string;
  label: string;
  scale: number;
  /** Center lat/lng to fly to */
  lat: number;
  lng: number;
};

export const WORLD_REGIONS: MapRegionPreset[] = [
  { id: "world", label: "World", scale: 1, lat: 15, lng: 0 },
  { id: "americas", label: "Americas", scale: 2.05, lat: 12, lng: -85 },
  { id: "europe", label: "Europe", scale: 3.1, lat: 50, lng: 14 },
  { id: "africa", label: "Africa", scale: 2.35, lat: 2, lng: 20 },
  { id: "mideast", label: "Middle East", scale: 3.3, lat: 27, lng: 45 },
  { id: "asia", label: "Asia", scale: 2.25, lat: 28, lng: 102 },
  { id: "oceania", label: "Oceania", scale: 2.7, lat: -22, lng: 138 },
];

type Props = {
  pins: WorldPin[];
  /** Called when a single prayer pin is tapped */
  onSelect?: (id: string) => void;
  /** Called when a cluster with multiple prayers (or a country) is tapped */
  onSelectCluster?: (info: { country: string; ids: string[]; lat: number; lng: number }) => void;
  /** Currently focused country name (highlighted on map) */
  selectedCountry?: string | null;
  /** Called when user taps a country polygon in explore mode */
  onSelectCountry?: (country: { name: string; lat: number; lng: number; prayerCount: number } | null) => void;
  /** When true, tapping anywhere on the map drops a pin via onPlace */
  placeMode?: boolean;
  /** Called when user drops a pin (in placeMode) */
  onPlace?: (lat: number, lng: number, countryName: string) => void;
  /** Cancel placeMode button handler */
  onCancelPlaceMode?: () => void;
  /** Currently placed user pin preview */
  placedPin?: { lat: number; lng: number; label?: string } | null;
  /** Smoothly fly map to these coordinates when this object reference changes */
  flyTo?: { lat: number; lng: number; scale?: number; token: number } | null;
};

const W = 1000;
const H = 500;
const MIN_SCALE = 1;
const MAX_SCALE = 6;
const ZOOM_STEP = 1.5;
const DRAG_THRESHOLD_PX = 6;

type ViewportTransform = {
  scale: number;
  tx: number;
  ty: number;
};

type CountryFeature = Feature<Geometry, { name?: string }>;

const COUNTRIES: CountryFeature[] = (
  feature(
    worldTopo as never,
    (worldTopo as never as { objects: { countries: never } }).objects.countries,
  ) as unknown as { features: CountryFeature[] }
).features;

const projection = geoEquirectangular().fitSize([W, H], {
  type: "Sphere",
} as never);
const pathGen = geoPath(projection);

function normalizeCountryName(name: string): string {
  const n = name.trim();
  if (n === "United States of America") return "United States";
  if (n === "Dem. Rep. Congo") return "Congo [DRC]";
  if (n === "Dominican Rep.") return "Dominican Republic";
  if (n === "Central African Rep.") return "Central African Republic";
  if (n === "S. Sudan") return "South Sudan";
  if (n === "Bosnia and Herz.") return "Bosnia and Herzegovina";
  if (n === "Czechia") return "Czech Republic";
  return n;
}

const COUNTRY_SHAPES = COUNTRIES.map((f, index) => {
  const rawName = f.properties?.name ?? "";
  const name = normalizeCountryName(rawName);
  const d = pathGen(f) ?? "";
  const centroid = pathGen.centroid(f);
  const bounds = pathGen.bounds(f);
  const validCentroid = Number.isFinite(centroid[0]) && Number.isFinite(centroid[1]);
  const cx = validCentroid ? centroid[0] : W / 2;
  const cy = validCentroid ? centroid[1] : H / 2;
  const inverted = projection.invert?.([cx, cy]);
  const lat = inverted ? Math.max(-85, Math.min(85, inverted[1])) : 0;
  const lng = inverted ? Math.max(-180, Math.min(180, inverted[0])) : 0;
  const bw = Math.max(12, (bounds?.[1]?.[0] ?? cx + 20) - (bounds?.[0]?.[0] ?? cx - 20));
  const bh = Math.max(12, (bounds?.[1]?.[1] ?? cy + 20) - (bounds?.[0]?.[1] ?? cy - 20));
  return {
    key: `${name || "land"}-${index}`,
    name,
    d,
    cx,
    cy,
    lat: Math.round(lat * 100) / 100,
    lng: Math.round(lng * 100) / 100,
    bw,
    bh,
  };
});

function project(lat: number, lng: number) {
  const p = projection([lng, lat]);
  return { x: p?.[0] ?? W / 2, y: p?.[1] ?? H / 2 };
}

function unproject(x: number, y: number) {
  const p = projection.invert?.([x, y]);
  const lng = p?.[0] ?? 0;
  const lat = p?.[1] ?? 0;
  return {
    lat: Math.max(-85, Math.min(85, lat)),
    lng: Math.max(-180, Math.min(180, lng)),
  };
}

export function countryAtLatLng(lat: number, lng: number): string | null {
  for (const f of COUNTRIES) {
    if (geoContains(f as never, [lng, lat])) {
      const name = f.properties?.name;
      return name ? normalizeCountryName(name) : null;
    }
  }
  return null;
}

function clampTransform(scale: number, tx: number, ty: number): ViewportTransform {
  const s = Math.max(MIN_SCALE, Math.min(MAX_SCALE, scale));
  if (s <= 1.001) return { scale: 1, tx: 0, ty: 0 };
  const minTx = W * (1 - s);
  const minTy = H * (1 - s);
  return {
    scale: s,
    tx: Math.max(minTx, Math.min(0, tx)),
    ty: Math.max(minTy, Math.min(0, ty)),
  };
}

function transformForCenter(lat: number, lng: number, targetScale: number): ViewportTransform {
  const s = Math.max(MIN_SCALE, Math.min(MAX_SCALE, targetScale));
  if (s <= 1.001) return { scale: 1, tx: 0, ty: 0 };
  const pt = project(lat, lng);
  return clampTransform(s, W / 2 - pt.x * s, H / 2 - pt.y * s);
}

type Cluster = {
  key: string;
  x: number;
  y: number;
  lat: number;
  lng: number;
  country: string;
  category: string;
  count: number;
  ids: string[];
};

function PrayerWorldMapImpl({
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
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoverPoint, setHoverPoint] = useState<{ x: number; y: number } | null>(null);
  const [hoveredCountry, setHoveredCountry] = useState<string | null>(null);
  const [activeClusterKey, setActiveClusterKey] = useState<string | null>(null);
  const [activeRegionId, setActiveRegionId] = useState<string>("world");
  const [view, setView] = useState<ViewportTransform>({ scale: 1, tx: 0, ty: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const viewRef = useRef(view);
  viewRef.current = view;
  const animRafRef = useRef<number | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);

  const pointersRef = useRef<Map<number, { clientX: number; clientY: number }>>(new Map());
  const gestureRef = useRef<{
    startClientX: number;
    startClientY: number;
    startTx: number;
    startTy: number;
    moved: boolean;
    wasMultiTouch: boolean;
    pinchStartDist: number;
    pinchStartScale: number;
    pinchMapFocalX: number;
    pinchMapFocalY: number;
  } | null>(null);
  const suppressNextClickRef = useRef(false);

  const cancelAnimation = useCallback(() => {
    if (animRafRef.current != null) {
      window.cancelAnimationFrame(animRafRef.current);
      animRafRef.current = null;
    }
  }, []);

  const animateToTransform = useCallback(
    (target: ViewportTransform, durationMs = 380) => {
      cancelAnimation();
      const start = viewRef.current;
      const clampedTarget = clampTransform(target.scale, target.tx, target.ty);
      if (
        Math.abs(start.scale - clampedTarget.scale) < 0.005 &&
        Math.abs(start.tx - clampedTarget.tx) < 0.5 &&
        Math.abs(start.ty - clampedTarget.ty) < 0.5
      ) {
        setView(clampedTarget);
        return;
      }
      const startedAt = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - startedAt) / durationMs);
        const ease = 1 - Math.pow(1 - t, 3);
        setView({
          scale: start.scale + (clampedTarget.scale - start.scale) * ease,
          tx: start.tx + (clampedTarget.tx - start.tx) * ease,
          ty: start.ty + (clampedTarget.ty - start.ty) * ease,
        });
        if (t < 1) {
          animRafRef.current = window.requestAnimationFrame(tick);
        } else {
          animRafRef.current = null;
        }
      };
      animRafRef.current = window.requestAnimationFrame(tick);
    },
    [cancelAnimation],
  );

  useEffect(() => () => cancelAnimation(), [cancelAnimation]);

  // External flyTo command (e.g., when user picks an active country pill or drops a pin via GPS/Search)
  useEffect(() => {
    if (!flyTo) return;
    const targetScale = flyTo.scale ?? Math.max(2.6, viewRef.current.scale);
    animateToTransform(transformForCenter(flyTo.lat, flyTo.lng, targetScale), 420);
    setActiveRegionId("");
  }, [flyTo, animateToTransform]);

  // Count prayers per country so countries with active prayers glow warmly on the map
  const countryStats = useMemo(() => {
    const counts = new Map<string, { count: number; ids: string[] }>();
    for (const p of pins) {
      const country = p.countryName || countryAtLatLng(p.lat, p.lng) || "Around the world";
      const existing = counts.get(country);
      if (existing) {
        existing.count += 1;
        existing.ids.push(p.id);
      } else {
        counts.set(country, { count: 1, ids: [p.id] });
      }
    }
    return counts;
  }, [pins]);

  // Group pins by country so each country dot represents all prayers there with a clear count badge
  const clusters = useMemo<Cluster[]>(() => {
    const map = new Map<string, Cluster>();
    for (const p of pins) {
      const country = p.countryName || countryAtLatLng(p.lat, p.lng) || "Around the world";
      const category = p.category ?? "Prayer";
      const key = country;
      const { x, y } = project(p.lat, p.lng);
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
        existing.ids.push(p.id);
        existing.x += (x - existing.x) / existing.count;
        existing.y += (y - existing.y) / existing.count;
        existing.lat += (p.lat - existing.lat) / existing.count;
        existing.lng += (p.lng - existing.lng) / existing.count;
      } else {
        map.set(key, {
          key,
          x,
          y,
          lat: p.lat,
          lng: p.lng,
          country,
          category,
          count: 1,
          ids: [p.id],
        });
      }
    }
    return [...map.values()].sort((a, b) => a.count - b.count);
  }, [pins]);

  const activeCluster = clusters.find((c) => c.key === activeClusterKey) ?? null;

  const clientToSvg = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: W / 2, y: H / 2 };
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: W / 2, y: H / 2 };
    return {
      x: ((clientX - rect.left) / rect.width) * W,
      y: ((clientY - rect.top) / rect.height) * H,
    };
  }, []);

  const zoomAroundSvgPoint = useCallback(
    (targetScale: number, focalSvgX: number, focalSvgY: number, animate = false) => {
      const prev = viewRef.current;
      const clampedScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, targetScale));
      const mapX = (focalSvgX - prev.tx) / prev.scale;
      const mapY = (focalSvgY - prev.ty) / prev.scale;
      const next = clampTransform(
        clampedScale,
        focalSvgX - mapX * clampedScale,
        focalSvgY - mapY * clampedScale,
      );
      if (animate) {
        animateToTransform(next, 260);
      } else {
        cancelAnimation();
        setView(next);
      }
      if (clampedScale <= 1.02) setActiveRegionId("world");
      else setActiveRegionId("");
    },
    [animateToTransform, cancelAnimation],
  );

  const handleZoomIn = useCallback(() => {
    zoomAroundSvgPoint(viewRef.current.scale * ZOOM_STEP, W / 2, H / 2, true);
  }, [zoomAroundSvgPoint]);

  const handleZoomOut = useCallback(() => {
    zoomAroundSvgPoint(viewRef.current.scale / ZOOM_STEP, W / 2, H / 2, true);
  }, [zoomAroundSvgPoint]);

  const handleReset = useCallback(() => {
    setActiveRegionId("world");
    setActiveClusterKey(null);
    onSelectCountry?.(null);
    animateToTransform({ scale: 1, tx: 0, ty: 0 }, 340);
  }, [animateToTransform, onSelectCountry]);

  const handleSelectRegion = useCallback(
    (region: MapRegionPreset) => {
      setActiveRegionId(region.id);
      if (region.id === "world") {
        animateToTransform({ scale: 1, tx: 0, ty: 0 }, 380);
      } else {
        animateToTransform(transformForCenter(region.lat, region.lng, region.scale), 420);
      }
    },
    [animateToTransform],
  );

  // Desktop wheel zoom when Ctrl/Meta is held OR while already zoomed in
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    function onWheel(e: WheelEvent) {
      if (!e.ctrlKey && !e.metaKey && viewRef.current.scale <= 1.01) return;
      e.preventDefault();
      const { x, y } = clientToSvg(e.clientX, e.clientY);
      const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
      zoomAroundSvgPoint(viewRef.current.scale * factor, x, y, false);
    }
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, [clientToSvg, zoomAroundSvgPoint]);

  function startPinchFromActivePointers() {
    const pts = Array.from(pointersRef.current.values());
    if (pts.length < 2) return;
    cancelAnimation();
    const [p1, p2] = pts;
    const dist = Math.hypot(p2.clientX - p1.clientX, p2.clientY - p1.clientY) || 1;
    const midSvg = clientToSvg((p1.clientX + p2.clientX) / 2, (p1.clientY + p2.clientY) / 2);
    const curr = viewRef.current;
    gestureRef.current = {
      startClientX: (p1.clientX + p2.clientX) / 2,
      startClientY: (p1.clientY + p2.clientY) / 2,
      startTx: curr.tx,
      startTy: curr.ty,
      moved: true,
      wasMultiTouch: true,
      pinchStartDist: dist,
      pinchStartScale: curr.scale,
      pinchMapFocalX: (midSvg.x - curr.tx) / curr.scale,
      pinchMapFocalY: (midSvg.y - curr.ty) / curr.scale,
    };
  }

  function handlePointerDown(e: React.PointerEvent<SVGSVGElement>) {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    pointersRef.current.set(e.pointerId, { clientX: e.clientX, clientY: e.clientY });

    // Only capture the pointer when zoomed in, placing a pin, or pinching —
    // otherwise let 1-finger vertical touch swipes scroll the page natively.
    const shouldCapture =
      viewRef.current.scale > 1.01 || placeMode || pointersRef.current.size >= 2;
    if (shouldCapture) {
      e.currentTarget.setPointerCapture(e.pointerId);
    }

    if (pointersRef.current.size === 1) {
      const curr = viewRef.current;
      gestureRef.current = {
        startClientX: e.clientX,
        startClientY: e.clientY,
        startTx: curr.tx,
        startTy: curr.ty,
        moved: false,
        wasMultiTouch: false,
        pinchStartDist: 1,
        pinchStartScale: curr.scale,
        pinchMapFocalX: 0,
        pinchMapFocalY: 0,
      };
    } else if (pointersRef.current.size === 2) {
      startPinchFromActivePointers();
      setIsDragging(true);
    }
  }

  function handlePointerMove(e: React.PointerEvent<SVGSVGElement>) {
    if (!pointersRef.current.has(e.pointerId)) {
      if (placeMode && svgRef.current) {
        const svgPt = clientToSvg(e.clientX, e.clientY);
        const curr = viewRef.current;
        setHoverPoint({
          x: (svgPt.x - curr.tx) / curr.scale,
          y: (svgPt.y - curr.ty) / curr.scale,
        });
      }
      return;
    }

    pointersRef.current.set(e.pointerId, { clientX: e.clientX, clientY: e.clientY });
    const g = gestureRef.current;
    if (!g || !svgRef.current) return;

    if (pointersRef.current.size >= 2) {
      const pts = Array.from(pointersRef.current.values());
      const [p1, p2] = pts;
      const dist = Math.hypot(p2.clientX - p1.clientX, p2.clientY - p1.clientY) || 1;
      const midSvg = clientToSvg((p1.clientX + p2.clientX) / 2, (p1.clientY + p2.clientY) / 2);
      const nextScale = Math.max(
        MIN_SCALE,
        Math.min(MAX_SCALE, g.pinchStartScale * (dist / g.pinchStartDist)),
      );
      const nextTx = midSvg.x - g.pinchMapFocalX * nextScale;
      const nextTy = midSvg.y - g.pinchMapFocalY * nextScale;
      g.moved = true;
      g.wasMultiTouch = true;
      setActiveRegionId(nextScale <= 1.02 ? "world" : "");
      setView(clampTransform(nextScale, nextTx, nextTy));
      return;
    }

    const dxPx = e.clientX - g.startClientX;
    const dyPx = e.clientY - g.startClientY;
    if (!g.moved && Math.hypot(dxPx, dyPx) >= DRAG_THRESHOLD_PX) {
      g.moved = true;
      if (viewRef.current.scale > 1.01) {
        cancelAnimation();
        setIsDragging(true);
      }
    }

    if (g.moved && viewRef.current.scale > 1.01) {
      const rect = svgRef.current.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dxSvg = (dxPx / rect.width) * W;
      const dySvg = (dyPx / rect.height) * H;
      setView(clampTransform(viewRef.current.scale, g.startTx + dxSvg, g.startTy + dySvg));
    }
  }

  function handlePointerUpOrCancel(e: React.PointerEvent<SVGSVGElement>) {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    pointersRef.current.delete(e.pointerId);

    const g = gestureRef.current;
    if (pointersRef.current.size === 0) {
      if (g?.moved || g?.wasMultiTouch) {
        suppressNextClickRef.current = true;
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 120);
      }
      gestureRef.current = null;
      setIsDragging(false);
    } else if (pointersRef.current.size === 1) {
      const remaining = Array.from(pointersRef.current.values())[0];
      const curr = viewRef.current;
      gestureRef.current = {
        startClientX: remaining.clientX,
        startClientY: remaining.clientY,
        startTx: curr.tx,
        startTy: curr.ty,
        moved: true,
        wasMultiTouch: true,
        pinchStartDist: 1,
        pinchStartScale: curr.scale,
        pinchMapFocalX: 0,
        pinchMapFocalY: 0,
      };
    }
  }

  function handleSvgClick(e: React.MouseEvent<SVGSVGElement>) {
    if (suppressNextClickRef.current || !svgRef.current) return;
    const svgPt = clientToSvg(e.clientX, e.clientY);
    const mapX = (svgPt.x - view.tx) / view.scale;
    const mapY = (svgPt.y - view.ty) / view.scale;
    const { lat, lng } = unproject(mapX, mapY);
    const roundedLat = Math.round(lat * 100) / 100;
    const roundedLng = Math.round(lng * 100) / 100;

    if (placeMode && onPlace) {
      const detected = countryAtLatLng(roundedLat, roundedLng) ?? "Around the world";
      onPlace(roundedLat, roundedLng, detected);
      return;
    }

    // Double-tap / double-click on ocean smoothly zooms in
    const now = Date.now();
    const prevTap = lastTapRef.current;
    if (
      prevTap &&
      now - prevTap.time < 320 &&
      Math.hypot(e.clientX - prevTap.x, e.clientY - prevTap.y) < 36
    ) {
      lastTapRef.current = null;
      const nextScale = viewRef.current.scale < 2.2 ? 2.5 : Math.min(MAX_SCALE, viewRef.current.scale * 1.6);
      zoomAroundSvgPoint(nextScale, svgPt.x, svgPt.y, true);
      return;
    }
    lastTapRef.current = { time: now, x: e.clientX, y: e.clientY };
  }

  function handleCountryTap(
    e: React.MouseEvent,
    shape: (typeof COUNTRY_SHAPES)[number],
  ) {
    if (suppressNextClickRef.current) return;
    if (placeMode && onPlace && svgRef.current) {
      e.stopPropagation();
      const svgPt = clientToSvg(e.clientX, e.clientY);
      const mapX = (svgPt.x - view.tx) / view.scale;
      const mapY = (svgPt.y - view.ty) / view.scale;
      const { lat, lng } = unproject(mapX, mapY);
      onPlace(
        Math.round(lat * 100) / 100,
        Math.round(lng * 100) / 100,
        shape.name || "Around the world",
      );
      return;
    }

    e.stopPropagation();
    const stats = countryStats.get(shape.name);
    const count = stats?.count ?? 0;

    // Smoothly zoom gently toward the tapped country for tactile feedback
    const fitScale = Math.max(
      2.1,
      Math.min(4.2, Math.min(W / (shape.bw * 2.8), H / (shape.bh * 2.8))),
    );
    animateToTransform(transformForCenter(shape.lat, shape.lng, fitScale), 400);
    setActiveRegionId("");
    setActiveClusterKey(count > 0 ? shape.name : null);

    onSelectCountry?.({
      name: shape.name,
      lat: shape.lat,
      lng: shape.lng,
      prayerCount: count,
    });
  }

  const placedPos = placedPin ? project(placedPin.lat, placedPin.lng) : null;
  const isZoomed = view.scale > 1.03;
  const strokeScale = 1 / Math.sqrt(view.scale);
  const readoutCountry = hoveredCountry || selectedCountry;
  const readoutCount = readoutCountry ? (countryStats.get(readoutCountry)?.count ?? 0) : 0;

  return (
    <div className="w-full space-y-2.5">
      {/* Region quick-jump strip (replaces awkward pinching on mobile) */}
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

      {/* Map canvas */}
      <div
        className={cn(
          "relative w-full overflow-hidden rounded-2xl border transition-colors",
          placeMode
            ? "border-primary/50 bg-primary/[0.04] ring-2 ring-primary/20"
            : "border-border/70 bg-muted/25",
        )}
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="xMidYMid meet"
          onClick={handleSvgClick}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUpOrCancel}
          onPointerCancel={handlePointerUpOrCancel}
          onMouseLeave={() => {
            setHoverPoint(null);
            setHoveredCountry(null);
          }}
          className={cn(
            "block w-full min-h-[270px] sm:min-h-[360px] h-auto select-none text-foreground",
            placeMode || isZoomed ? "touch-none" : "touch-pan-y",
            placeMode
              ? "cursor-crosshair"
              : isDragging
                ? "cursor-grabbing"
                : isZoomed
                  ? "cursor-grab"
                  : "cursor-default",
          )}
          role="img"
          aria-label="Interactive world prayer map — tap a country or glowing prayer dot to explore"
        >
          <defs>
            <linearGradient id="ocean-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.06" />
              <stop offset="50%" stopColor="var(--muted)" stopOpacity="0.35" />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.04" />
            </linearGradient>
            <pattern id="dotgrid" x="0" y="0" width="16" height="16" patternUnits="userSpaceOnUse">
              <circle cx="1" cy="1" r="0.65" fill="currentColor" opacity="0.14" />
            </pattern>
            {clusters.map((c) => (
              <radialGradient key={`g-${c.key}`} id={`glow-${c.key.replace(/[^a-zA-Z0-9]/g, "")}`}>
                <stop offset="0%" stopColor={categoryColor(c.category)} stopOpacity="0.6" />
                <stop offset="100%" stopColor={categoryColor(c.category)} stopOpacity="0" />
              </radialGradient>
            ))}
          </defs>

          <rect width={W} height={H} fill="url(#ocean-grad)" />
          <rect width={W} height={H} fill="url(#dotgrid)" />

          <g transform={`translate(${view.tx}, ${view.ty}) scale(${view.scale})`}>
            {/* Subtle graticule */}
            <g stroke="currentColor" strokeOpacity="0.06" strokeWidth={0.6 * strokeScale}>
              {[100, 200, 300, 400].map((y) => (
                <line key={`h${y}`} x1="0" y1={y} x2={W} y2={y} />
              ))}
              {[200, 400, 600, 800].map((x) => (
                <line key={`v${x}`} x1={x} y1="0" x2={x} y2={H} />
              ))}
              <line
                x1="0"
                y1={H / 2}
                x2={W}
                y2={H / 2}
                strokeOpacity="0.13"
                strokeDasharray={`${3 * strokeScale} ${3 * strokeScale}`}
              />
            </g>

            {/* Interactive countries with live prayer activity shading */}
            <g strokeLinejoin="round">
              {COUNTRY_SHAPES.map((shape) => {
                const count = countryStats.get(shape.name)?.count ?? 0;
                const isSelected = Boolean(selectedCountry && shape.name === selectedCountry);
                const isHovered = Boolean(hoveredCountry && shape.name === hoveredCountry);
                const hasPrayers = count > 0;

                const fill = isSelected
                  ? "var(--primary)"
                  : isHovered
                    ? "var(--primary)"
                    : hasPrayers
                      ? "var(--prayer)"
                      : "currentColor";
                const fillOpacity = isSelected
                  ? 0.36
                  : isHovered
                    ? 0.28
                    : hasPrayers
                      ? Math.min(0.32, 0.16 + Math.log2(count + 1) * 0.06)
                      : 0.16;
                const stroke = isSelected || isHovered ? "var(--primary)" : "currentColor";
                const strokeOpacity = isSelected ? 0.85 : isHovered ? 0.65 : hasPrayers ? 0.38 : 0.24;

                return (
                  <path
                    key={shape.key}
                    d={shape.d}
                    fill={fill}
                    fillOpacity={fillOpacity}
                    stroke={stroke}
                    strokeOpacity={strokeOpacity}
                    strokeWidth={(isSelected ? 1.15 : isHovered ? 0.9 : 0.5) * strokeScale}
                    onMouseEnter={() => {
                      if (shape.name) setHoveredCountry(shape.name);
                    }}
                    onClick={(e) => handleCountryTap(e, shape)}
                    style={{
                      cursor: placeMode ? "crosshair" : "pointer",
                      transition: "fill-opacity 160ms ease, stroke-opacity 160ms ease",
                    }}
                  >
                    <title>
                      {shape.name}
                      {count > 0 ? ` (${count} ${count === 1 ? "prayer" : "prayers"})` : ""}
                    </title>
                  </path>
                );
              })}
            </g>

            {/* Interactive prayer cluster pins with count badges */}
            <g>
              {clusters.map((c) => {
                const color = categoryColor(c.category);
                const baseR = Math.min(13, 5.5 + Math.log2(c.count + 1) * 2.1);
                const r = baseR / Math.pow(view.scale, 0.68);
                const hitR = Math.max(20 / view.scale, r * 2.2);
                const isActive =
                  activeClusterKey === c.key ||
                  Boolean(selectedCountry && selectedCountry === c.country);
                const gid = `glow-${c.key.replace(/[^a-zA-Z0-9]/g, "")}`;
                return (
                  <g
                    key={c.key}
                    onMouseEnter={() => {
                      setActiveClusterKey(c.key);
                      setHoveredCountry(c.country);
                    }}
                    onClick={(e) => {
                      if (suppressNextClickRef.current) return;
                      e.stopPropagation();
                      if (placeMode && onPlace) {
                        onPlace(c.lat, c.lng, c.country);
                        return;
                      }
                      setActiveClusterKey(c.key);
                      if (c.count === 1 && onSelect) {
                        onSelect(c.ids[0]);
                      } else if (onSelectCluster) {
                        animateToTransform(transformForCenter(c.lat, c.lng, Math.max(2.6, viewRef.current.scale)), 380);
                        onSelectCluster({
                          country: c.country,
                          ids: c.ids,
                          lat: c.lat,
                          lng: c.lng,
                        });
                      } else {
                        onSelect?.(c.ids[0]);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        e.stopPropagation();
                        setActiveClusterKey(c.key);
                        if (c.count === 1 && onSelect) onSelect(c.ids[0]);
                        else if (onSelectCluster)
                          onSelectCluster({
                            country: c.country,
                            ids: c.ids,
                            lat: c.lat,
                            lng: c.lng,
                          });
                        else onSelect?.(c.ids[0]);
                      }
                    }}
                    style={{ cursor: "pointer" }}
                    role="button"
                    tabIndex={0}
                    onFocus={() => setActiveClusterKey(c.key)}
                    aria-label={`${c.country}: ${c.count} ${c.count === 1 ? "prayer" : "prayers"}`}
                  >
                    {/* Generous invisible hit area */}
                    <circle cx={c.x} cy={c.y} r={hitR} fill="transparent" />
                    {/* Soft radial glow */}
                    <circle cx={c.x} cy={c.y} r={r * 3.1} fill={`url(#${gid})`} />
                    {/* Pulsing halo */}
                    <circle
                      cx={c.x}
                      cy={c.y}
                      r={r * 1.9}
                      fill={color}
                      fillOpacity="0.24"
                      className="animate-selah-pulse"
                    />
                    {/* Core pin dot */}
                    <circle
                      cx={c.x}
                      cy={c.y}
                      r={r}
                      fill={color}
                      stroke="var(--background)"
                      strokeWidth={(isActive ? 2.8 : 1.75) * strokeScale}
                    />
                    {/* Count label inside multi-prayer pins */}
                    {c.count > 1 && (
                      <text
                        x={c.x}
                        y={c.y + r * 0.34}
                        textAnchor="middle"
                        fill="#ffffff"
                        fontSize={Math.max(5, r * 1.05)}
                        fontWeight={700}
                        style={{ pointerEvents: "none", userSelect: "none" }}
                      >
                        {c.count > 99 ? "99+" : c.count}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* User's placed prayer pin */}
              {placedPos && (
                <g style={{ pointerEvents: "none" }}>
                  <circle
                    cx={placedPos.x}
                    cy={placedPos.y}
                    r={18 * strokeScale}
                    fill="var(--success)"
                    fillOpacity="0.3"
                    className="animate-selah-pulse"
                  />
                  <circle
                    cx={placedPos.x}
                    cy={placedPos.y}
                    r={6.5 * strokeScale}
                    fill="var(--success)"
                    stroke="var(--background)"
                    strokeWidth={2 * strokeScale}
                  />
                </g>
              )}

              {/* Targeting reticle while hovering in placeMode */}
              {placeMode && hoverPoint && !isDragging && (
                <g style={{ pointerEvents: "none" }}>
                  <circle
                    cx={hoverPoint.x}
                    cy={hoverPoint.y}
                    r={11 * strokeScale}
                    fill="var(--primary)"
                    fillOpacity="0.16"
                    stroke="var(--primary)"
                    strokeWidth={1.2 * strokeScale}
                  />
                  <circle
                    cx={hoverPoint.x}
                    cy={hoverPoint.y}
                    r={3 * strokeScale}
                    fill="var(--primary)"
                  />
                </g>
              )}
            </g>
          </g>
        </svg>

        {/* Top-left live overlay: Place mode banner OR hovered/selected country readout */}
        {placeMode ? (
          <div className="pointer-events-auto absolute left-2.5 right-2.5 top-2.5 z-10 flex items-center justify-between gap-2 rounded-2xl border border-primary/40 bg-background/95 px-3.5 py-2 text-xs shadow-md backdrop-blur-md">
            <span className="flex min-w-0 items-center gap-2 font-medium text-foreground">
              <Crosshair className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <span className="truncate">
                {hoveredCountry
                  ? `Tap to pin in ${hoveredCountry}`
                  : "Tap anywhere on the map to place your prayer"}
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
        ) : readoutCountry ? (
          <div className="pointer-events-auto absolute left-2.5 top-2.5 z-10 flex max-w-[calc(100%-5.5rem)] items-center gap-2 rounded-full border border-border/90 bg-background/95 px-3 py-1.5 text-xs text-foreground shadow-soft backdrop-blur-md">
            {readoutCount > 0 ? (
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-prayer" aria-hidden="true" />
            ) : (
              <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
            )}
            <span className="truncate font-medium">
              {readoutCountry}
              {readoutCount > 0
                ? ` · ${readoutCount} ${readoutCount === 1 ? "prayer" : "prayers"}`
                : " · Tap to explore"}
            </span>
            {selectedCountry && (
              <button
                type="button"
                onClick={() => {
                  setActiveClusterKey(null);
                  onSelectCountry?.(null);
                }}
                aria-label="Clear selected country"
                className="shrink-0 rounded-full p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        ) : activeCluster ? (
          <div className="pointer-events-auto absolute left-2.5 top-2.5 z-10 flex max-w-[calc(100%-5.5rem)] items-center gap-2 rounded-full border border-border/90 bg-background/95 px-3 py-1.5 text-xs text-foreground shadow-soft backdrop-blur-md">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ background: categoryColor(activeCluster.category) }}
            />
            <span className="truncate font-medium">
              {activeCluster.country} · {activeCluster.count}{" "}
              {activeCluster.count === 1 ? "prayer" : "prayers"}
            </span>
            <button
              type="button"
              onClick={() => setActiveClusterKey(null)}
              aria-label="Dismiss readout"
              className="shrink-0 rounded-full p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ) : null}

        {/* Touch-friendly zoom & pan reset controls */}
        <div
          className="absolute bottom-2.5 right-2.5 z-10 flex flex-col items-center gap-1.5"
          role="group"
          aria-label="Map zoom controls"
        >
          {isZoomed && (
            <span className="rounded-full border border-border bg-background/95 px-2 py-0.5 font-mono text-[10px] font-medium tabular-nums text-foreground shadow-2xs backdrop-blur-md">
              {view.scale.toFixed(1)}×
            </span>
          )}
          <div className="flex flex-col overflow-hidden rounded-2xl border border-border/90 bg-background/95 shadow-soft backdrop-blur-md divide-y divide-border">
            <button
              type="button"
              onClick={handleZoomIn}
              disabled={view.scale >= MAX_SCALE - 0.01}
              aria-label="Zoom in"
              className="flex h-10 w-10 items-center justify-center text-foreground transition hover:bg-accent active:scale-95 disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={view.scale <= MIN_SCALE + 0.01}
              aria-label="Zoom out"
              className="flex h-10 w-10 items-center justify-center text-foreground transition hover:bg-accent active:scale-95 disabled:opacity-40"
            >
              <Minus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleReset}
              disabled={!isZoomed && !selectedCountry}
              aria-label="Reset map view"
              className="flex h-10 w-10 items-center justify-center text-foreground transition hover:bg-accent active:scale-95 disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      <p className="text-center text-xs text-muted-foreground">
        {placeMode
          ? "Tap any country or spot on the map to set your general prayer region."
          : "Tap any country or glowing dot to read prayers there · pinch or double-tap to zoom."}
      </p>
    </div>
  );
}

export const PrayerWorldMap = memo(PrayerWorldMapImpl);
