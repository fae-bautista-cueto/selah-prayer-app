import { memo, useMemo, useRef, useState } from "react";
import { geoEquirectangular, geoPath, geoContains } from "d3-geo";
import { feature } from "topojson-client";
import type { Feature, Geometry } from "geojson";
import worldTopo from "world-atlas/countries-110m.json";
import { categoryColor } from "@/lib/mapStyle";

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
        // running centroid keeps the dot near the group
        existing.x += (x - existing.x) / existing.count;
        existing.y += (y - existing.y) / existing.count;
      } else {
        map.set(key, { key, x, y, country, category, count: 1, ids: [p.id] });
      }
    }
    return [...map.values()].sort((a, b) => a.count - b.count);
  }, [pins]);

  const activeCluster = clusters.find((c) => c.key === active) ?? null;

  function handleClick(e: React.MouseEvent<SVGSVGElement>) {
    if (!onPlace || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    const { lat, lng } = unproject(x, y);
    onPlace(Math.round(lat * 100) / 100, Math.round(lng * 100) / 100);
  }

  const placedPos = placedPin ? project(placedPin.lat, placedPin.lng) : null;

  return (
    <div className="w-full">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        onClick={handleClick}
        onMouseMove={(e) => {
          if (!onPlace || !svgRef.current) return;
          const rect = svgRef.current.getBoundingClientRect();
          setHover({
            x: ((e.clientX - rect.left) / rect.width) * W,
            y: ((e.clientY - rect.top) / rect.height) * H,
          });
        }}
        onMouseLeave={() => { setHover(null); setActive(null); }}
        className={"h-auto w-full select-none text-foreground " + (onPlace ? "cursor-crosshair" : "")}
        role="img"
        aria-label="World prayer map"
      >
        <defs>
          <linearGradient id="ocean-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--muted)" stopOpacity="0.5" />
            <stop offset="100%" stopColor="var(--muted)" stopOpacity="0.2" />
          </linearGradient>
          <pattern id="dotgrid" x="0" y="0" width="14" height="14" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="0.7" fill="currentColor" opacity="0.18" />
          </pattern>
        </defs>

        <rect width={W} height={H} fill="url(#ocean-grad)" />
        <rect width={W} height={H} fill="url(#dotgrid)" />

        {/* graticule */}
        <g stroke="currentColor" strokeOpacity="0.07" strokeWidth="0.6">
          {[100, 200, 300, 400].map((y) => (
            <line key={`h${y}`} x1="0" y1={y} x2={W} y2={y} />
          ))}
          {[200, 400, 600, 800].map((x) => (
            <line key={`v${x}`} x1={x} y1="0" x2={x} y2={H} />
          ))}
          <line x1="0" y1={H / 2} x2={W} y2={H / 2} strokeOpacity="0.16" strokeDasharray="3 3" />
        </g>

        {/* Real country outlines */}
        <g stroke="currentColor" strokeOpacity="0.28" strokeWidth="0.5" strokeLinejoin="round">
          {COUNTRY_PATHS.map((c, i) => (
            <path key={c.name || i} d={c.d} fill="currentColor" fillOpacity="0.22">
              <title>{c.name}</title>
            </path>
          ))}
        </g>

        <defs>
          {clusters.map((c) => (
            <radialGradient key={`g-${c.key}`} id={`glow-${c.key.replace(/[^a-zA-Z0-9]/g, "")}`}>
              <stop offset="0%" stopColor={categoryColor(c.category)} stopOpacity="0.55" />
              <stop offset="100%" stopColor={categoryColor(c.category)} stopOpacity="0" />
            </radialGradient>
          ))}
        </defs>

        <g>
          {clusters.map((c) => {
            const color = categoryColor(c.category);
            // Pin size scales with how many prayers are gathered there.
            const r = Math.min(11, 4 + Math.log2(c.count + 1) * 1.6);
            const isActive = active === c.key;
            const dim = active !== null && !isActive;
            const gid = `glow-${c.key.replace(/[^a-zA-Z0-9]/g, "")}`;
            return (
              <g
                key={c.key}
                onMouseEnter={() => setActive(c.key)}
                onClick={(e) => {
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
                {/* soft glow */}
                <circle cx={c.x} cy={c.y} r={r * 3.2} fill={`url(#${gid})`} />
                {/* pulsing ring */}
                <circle cx={c.x} cy={c.y} r={r * 1.9} fill={color} fillOpacity="0.22" className="animate-selah-pulse" />
                {/* center dot */}
                <circle cx={c.x} cy={c.y} r={r} fill={color} stroke="var(--background)" strokeWidth={isActive ? 3 : 1.75} />
              </g>
            );
          })}

          {placedPos && (
            <g style={{ pointerEvents: "none" }}>
              <circle cx={placedPos.x} cy={placedPos.y} r={16} fill="var(--success)" fillOpacity="0.32" className="animate-selah-pulse" />
              <circle cx={placedPos.x} cy={placedPos.y} r={6} fill="var(--success)" stroke="var(--background)" strokeWidth={2} />
            </g>
          )}

          {onPlace && hover && !placedPin && (
            <g style={{ pointerEvents: "none" }}>
              <circle cx={hover.x} cy={hover.y} r={5} fill="var(--primary)" fillOpacity="0.45" />
            </g>
          )}
        </g>

        {/* Tooltip: Country · Category · Count */}
        {activeCluster && (
          (() => {
            const label = `${activeCluster.country} · ${activeCluster.category} · ${activeCluster.count}`;
            const w = Math.max(130, label.length * 8.2 + 26);
            const x = Math.max(4, Math.min(W - w - 4, activeCluster.x - w / 2));
            const y = activeCluster.y > 60 ? activeCluster.y - 48 : activeCluster.y + 20;
            return (
              <g style={{ pointerEvents: "none" }}>
                <rect x={x} y={y} width={w} height={34} rx={17} fill="var(--card)" stroke="var(--border)" strokeWidth={1} />
                <circle cx={x + 16} cy={y + 17} r={5} fill={categoryColor(activeCluster.category)} />
                <text x={x + 28} y={y + 22} fontSize="14" fill="var(--foreground)">{label}</text>
              </g>
            );
          })()
        )}
      </svg>
      <p className="text-[11px] text-center text-muted-foreground pt-2">
        {onPlace ? "Tap anywhere on the map to drop a prayer pin — tap a dot to see country, category and count." : "Hover or tap a dot to see country, category and prayer count."}
      </p>
    </div>
  );
}

export const PrayerWorldMap = memo(PrayerWorldMapImpl);
