import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { geoEquirectangular, geoPath, geoContains } from "d3-geo";
import { feature } from "topojson-client";
import type { Feature, Geometry } from "geojson";
import worldTopo from "world-atlas/countries-110m.json";
import { Minus, Plus, RotateCcw, X } from "lucide-react";
import { categoryColor } from "@/lib/mapStyle";
import { cn } from "@/lib/utils";

export type WorldPin = {
  id: string;
  lat: number;
  lng: number;
  category?: string | null;
};

type Props = {
  pins: WorldPin[];
  onSelect?: (id: string) => void;
  onPlace?: (lat: number, lng: number) => void;
  placedPin?: { lat: number; lng: number } | null;
};

const W = 1000;
const H = 500;
const MIN_SCALE = 1;
const MAX_SCALE = 5;
const ZOOM_STEP = 1.45;
const DRAG_THRESHOLD_PX = 6;

type ViewportTransform = {
  scale: number;
  tx: number;
  ty: number;
};

type CountryFeature = Feature<Geometry, { name?: string }>;

// Real country outlines from Natural Earth (world-atlas 110m).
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

const COUNTRY_PATHS = COUNTRIES.map((f) => ({
  name: f.properties?.name ?? "",
  d: pathGen(f) ?? "",
}));

function project(lat: number, lng: number) {
  const p = projection([lng, lat]);
  return { x: p?.[0] ?? 0, y: p?.[1] ?? 0 };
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

function countryAt(lat: number, lng: number): string | null {
  for (const f of COUNTRIES) {
    if (geoContains(f as never, [lng, lat])) return f.properties?.name ?? null;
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

type Cluster = {
  key: string;
  x: number;
  y: number;
  country: string;
  category: string;
  count: number;
  ids: string[];
};

function PrayerWorldMapImpl({ pins, onSelect, onPlace, placedPin }: Props) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [view, setView] = useState<ViewportTransform>({ scale: 1, tx: 0, ty: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const viewRef = useRef(view);
  viewRef.current = view;

  // Multi-touch pointer tracking for 1-finger pan and 2-finger pinch-to-zoom.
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

  // Group pins by country + category so the tooltip can show a prayer count.
  const clusters = useMemo<Cluster[]>(() => {
    const map = new Map<string, Cluster>();
    for (const p of pins) {
      const country = countryAt(p.lat, p.lng) ?? "At sea";
      const category = p.category ?? "Prayer";
      const key = `${country}|${category}`;
      const { x, y } = project(p.lat, p.lng);
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
        existing.ids.push(p.id);
        existing.x += (x - existing.x) / existing.count;
        existing.y += (y - existing.y) / existing.count;
      } else {
        map.set(key, { key, x, y, country, category, count: 1, ids: [p.id] });
      }
    }
    return [...map.values()].sort((a, b) => a.count - b.count);
  }, [pins]);

  const activeCluster = clusters.find((c) => c.key === active) ?? null;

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

  const zoomAroundSvgPoint = useCallback((targetScale: number, focalSvgX: number, focalSvgY: number) => {
    setView((prev) => {
      const clampedScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, targetScale));
      const mapX = (focalSvgX - prev.tx) / prev.scale;
      const mapY = (focalSvgY - prev.ty) / prev.scale;
      const nextTx = focalSvgX - mapX * clampedScale;
      const nextTy = focalSvgY - mapY * clampedScale;
      return clampTransform(clampedScale, nextTx, nextTy);
    });
  }, []);

  const handleZoomIn = useCallback(() => {
    zoomAroundSvgPoint(viewRef.current.scale * ZOOM_STEP, W / 2, H / 2);
  }, [zoomAroundSvgPoint]);

  const handleZoomOut = useCallback(() => {
    zoomAroundSvgPoint(viewRef.current.scale / ZOOM_STEP, W / 2, H / 2);
  }, [zoomAroundSvgPoint]);

  const handleReset = useCallback(() => {
    setView({ scale: 1, tx: 0, ty: 0 });
  }, []);

  // Desktop wheel zoom when Ctrl/Meta is held OR while already zoomed in (preserves normal page scroll at 1x).
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    function onWheel(e: WheelEvent) {
      if (!e.ctrlKey && !e.metaKey && viewRef.current.scale <= 1.01) return;
      e.preventDefault();
      const { x, y } = clientToSvg(e.clientX, e.clientY);
      const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
      zoomAroundSvgPoint(viewRef.current.scale * factor, x, y);
    }
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, [clientToSvg, zoomAroundSvgPoint]);

  function startPinchFromActivePointers() {
    const pts = Array.from(pointersRef.current.values());
    if (pts.length < 2) return;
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
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { clientX: e.clientX, clientY: e.clientY });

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
      if (onPlace && svgRef.current) {
        const svgPt = clientToSvg(e.clientX, e.clientY);
        const curr = viewRef.current;
        setHover({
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
      setView(clampTransform(nextScale, nextTx, nextTy));
      return;
    }

    // 1-finger or mouse pan when zoomed in
    const dxPx = e.clientX - g.startClientX;
    const dyPx = e.clientY - g.startClientY;
    if (!g.moved && Math.hypot(dxPx, dyPx) >= DRAG_THRESHOLD_PX) {
      g.moved = true;
      if (viewRef.current.scale > 1.01) setIsDragging(true);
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
      // Transition cleanly from 2-finger pinch back to 1-finger pan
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

  function handleClick(e: React.MouseEvent<SVGSVGElement>) {
    if (suppressNextClickRef.current) return;
    if (!onPlace || !svgRef.current) return;
    const svgPt = clientToSvg(e.clientX, e.clientY);
    const mapX = (svgPt.x - view.tx) / view.scale;
    const mapY = (svgPt.y - view.ty) / view.scale;
    const { lat, lng } = unproject(mapX, mapY);
    onPlace(Math.round(lat * 100) / 100, Math.round(lng * 100) / 100);
  }

  const placedPos = placedPin ? project(placedPin.lat, placedPin.lng) : null;
  const isZoomed = view.scale > 1.02;
  const strokeScale = 1 / Math.sqrt(view.scale);

  return (
    <div className="w-full">
      <div className="relative w-full overflow-hidden rounded-2xl bg-muted/25">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="xMidYMid meet"
          onClick={handleClick}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUpOrCancel}
          onPointerCancel={handlePointerUpOrCancel}
          onMouseLeave={() => {
            setHover(null);
          }}
          className={cn(
            "block w-full min-h-[240px] sm:min-h-[320px] h-auto select-none touch-none text-foreground",
            isDragging ? "cursor-grabbing" : isZoomed ? "cursor-grab" : onPlace ? "cursor-crosshair" : "",
          )}
          role="img"
          aria-label="Interactive world prayer map with zoom and pan"
        >
          <defs>
            <linearGradient id="ocean-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--muted)" stopOpacity="0.5" />
              <stop offset="100%" stopColor="var(--muted)" stopOpacity="0.2" />
            </linearGradient>
            <pattern id="dotgrid" x="0" y="0" width="14" height="14" patternUnits="userSpaceOnUse">
              <circle cx="1" cy="1" r="0.7" fill="currentColor" opacity="0.18" />
            </pattern>
            {clusters.map((c) => (
              <radialGradient key={`g-${c.key}`} id={`glow-${c.key.replace(/[^a-zA-Z0-9]/g, "")}`}>
                <stop offset="0%" stopColor={categoryColor(c.category)} stopOpacity="0.55" />
                <stop offset="100%" stopColor={categoryColor(c.category)} stopOpacity="0" />
              </radialGradient>
            ))}
          </defs>

          <rect width={W} height={H} fill="url(#ocean-grad)" />
          <rect width={W} height={H} fill="url(#dotgrid)" />

          <g transform={`translate(${view.tx}, ${view.ty}) scale(${view.scale})`}>
            {/* graticule */}
            <g stroke="currentColor" strokeOpacity="0.07" strokeWidth={0.6 * strokeScale}>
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
                strokeOpacity="0.16"
                strokeDasharray={`${3 * strokeScale} ${3 * strokeScale}`}
              />
            </g>

            {/* Real country outlines */}
            <g
              stroke="currentColor"
              strokeOpacity="0.28"
              strokeWidth={0.5 * strokeScale}
              strokeLinejoin="round"
            >
              {COUNTRY_PATHS.map((c, i) => (
                <path key={c.name || i} d={c.d} fill="currentColor" fillOpacity="0.22">
                  <title>{c.name}</title>
                </path>
              ))}
            </g>

            {/* Prayer pins */}
            <g>
              {clusters.map((c) => {
                const color = categoryColor(c.category);
                const baseR = Math.min(11, 4 + Math.log2(c.count + 1) * 1.6);
                const r = baseR / Math.pow(view.scale, 0.65);
                const hitR = Math.max(18 / view.scale, r * 2.2);
                const isActive = active === c.key;
                const dim = active !== null && !isActive;
                const gid = `glow-${c.key.replace(/[^a-zA-Z0-9]/g, "")}`;
                return (
                  <g
                    key={c.key}
                    onMouseEnter={() => setActive(c.key)}
                    onClick={(e) => {
                      if (suppressNextClickRef.current) return;
                      e.stopPropagation();
                      setActive(c.key);
                      onSelect?.(c.ids[0]);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        e.stopPropagation();
                        setActive(c.key);
                        onSelect?.(c.ids[0]);
                      }
                    }}
                    style={{ cursor: "pointer", opacity: dim ? 0.35 : 1, transition: "opacity 200ms" }}
                    role="button"
                    tabIndex={0}
                    onFocus={() => setActive(c.key)}
                    aria-label={`${c.country} · ${c.category} · ${c.count}`}
                  >
                    {/* generous transparent touch target */}
                    <circle cx={c.x} cy={c.y} r={hitR} fill="transparent" />
                    {/* soft glow */}
                    <circle cx={c.x} cy={c.y} r={r * 3.2} fill={`url(#${gid})`} />
                    {/* pulsing ring */}
                    <circle
                      cx={c.x}
                      cy={c.y}
                      r={r * 1.9}
                      fill={color}
                      fillOpacity="0.22"
                      className="animate-selah-pulse"
                    />
                    {/* center dot */}
                    <circle
                      cx={c.x}
                      cy={c.y}
                      r={r}
                      fill={color}
                      stroke="var(--background)"
                      strokeWidth={(isActive ? 3 : 1.75) * strokeScale}
                    />
                  </g>
                );
              })}

              {placedPos && (
                <g style={{ pointerEvents: "none" }}>
                  <circle
                    cx={placedPos.x}
                    cy={placedPos.y}
                    r={16 * strokeScale}
                    fill="var(--success)"
                    fillOpacity="0.32"
                    className="animate-selah-pulse"
                  />
                  <circle
                    cx={placedPos.x}
                    cy={placedPos.y}
                    r={6 * strokeScale}
                    fill="var(--success)"
                    stroke="var(--background)"
                    strokeWidth={2 * strokeScale}
                  />
                </g>
              )}

              {onPlace && hover && !placedPin && !isDragging && (
                <g style={{ pointerEvents: "none" }}>
                  <circle
                    cx={hover.x}
                    cy={hover.y}
                    r={5 * strokeScale}
                    fill="var(--primary)"
                    fillOpacity="0.45"
                  />
                </g>
              )}
            </g>
          </g>
        </svg>

        {/* Active cluster badge (always crisp & legible on mobile at any zoom level) */}
        {activeCluster && (
          <div className="pointer-events-auto absolute left-2.5 top-2.5 z-10 flex max-w-[calc(100%-5.5rem)] items-center gap-2 rounded-full border border-border bg-card/95 px-3 py-1.5 text-xs text-foreground shadow-soft backdrop-blur-md">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ background: categoryColor(activeCluster.category) }}
            />
            <span className="truncate font-medium">
              {activeCluster.country} · {activeCluster.category} · {activeCluster.count}
            </span>
            <button
              type="button"
              onClick={() => setActive(null)}
              aria-label="Clear selected cluster"
              className="shrink-0 rounded-full p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )}

        {/* Touch-friendly zoom & pan reset controls */}
        <div
          className="absolute bottom-2.5 right-2.5 z-10 flex flex-col items-center gap-1.5"
          role="group"
          aria-label="Map zoom controls"
        >
          {isZoomed && (
            <span className="rounded-full border border-border bg-card/95 px-2 py-0.5 font-mono text-[10px] font-medium tabular-nums text-foreground shadow-2xs backdrop-blur-md">
              {view.scale.toFixed(1)}×
            </span>
          )}
          <div className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card/95 shadow-soft backdrop-blur-md divide-y divide-border">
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
              disabled={!isZoomed}
              aria-label="Reset map view"
              className="flex h-10 w-10 items-center justify-center text-foreground transition hover:bg-accent active:scale-95 disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      <p className="pt-2 text-center text-[11px] text-muted-foreground">
        {onPlace
          ? "Pinch or use +/− to zoom, drag to pan, tap anywhere to drop a pin, or tap a dot to view prayers."
          : "Pinch or use +/− to zoom, drag to pan, and tap a dot to view prayers."}
      </p>
    </div>
  );
}

export const PrayerWorldMap = memo(PrayerWorldMapImpl);
