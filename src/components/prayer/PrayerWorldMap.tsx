import { memo, useRef, useState } from "react";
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

function project(lat: number, lng: number) {
  return { x: ((lng + 180) / 360) * W, y: ((90 - lat) / 180) * H };
}
function unproject(x: number, y: number) {
  return {
    lat: Math.max(-85, Math.min(85, 90 - (y / H) * 180)),
    lng: Math.max(-180, Math.min(180, (x / W) * 360 - 180)),
  };
}

// Hand-drawn-style continent silhouettes — visually familiar, not survey-accurate.
const CONTINENTS = [
  // North America
  "M70,90 Q60,70 95,55 Q140,40 200,55 Q245,70 270,105 Q280,140 255,165 Q230,175 215,200 Q200,235 175,240 Q145,235 120,210 Q90,180 75,150 Q60,120 70,90 Z",
  // Central America
  "M235,235 Q255,240 270,260 Q278,278 268,295 Q255,293 248,275 Q240,258 235,235 Z",
  // South America
  "M275,285 Q305,270 335,290 Q360,315 365,360 Q360,405 340,435 Q315,460 295,445 Q275,415 270,370 Q268,325 275,285 Z",
  // Greenland
  "M340,55 Q360,40 385,50 Q395,75 380,95 Q360,100 345,85 Q335,70 340,55 Z",
  // Europe
  "M475,85 Q500,70 540,75 Q575,80 595,100 Q605,120 590,135 Q565,145 535,140 Q505,135 485,120 Q470,105 475,85 Z",
  // Scandinavia
  "M535,60 Q555,52 570,68 Q565,85 545,82 Q533,72 535,60 Z",
  // Africa
  "M510,165 Q545,160 580,175 Q610,200 615,250 Q610,300 595,335 Q575,365 550,365 Q525,345 515,310 Q505,275 503,235 Q502,195 510,165 Z",
  // Middle East / Arabia
  "M605,170 Q640,165 665,180 Q670,205 650,220 Q625,218 610,202 Q600,185 605,170 Z",
  // Asia mainland
  "M610,90 Q665,70 740,80 Q820,90 875,115 Q905,135 895,165 Q860,180 815,178 Q765,175 720,170 Q680,165 650,150 Q620,135 610,115 Z",
  // East Asia bulge
  "M780,170 Q820,170 855,190 Q880,205 865,225 Q830,230 800,218 Q780,202 780,170 Z",
  // India
  "M695,180 Q720,180 735,205 Q738,238 720,253 Q702,248 695,222 Q690,200 695,180 Z",
  // SE Asia islands
  "M820,240 Q840,232 860,242 Q870,255 858,265 Q838,265 825,255 Q818,247 820,240 Z",
  "M870,265 Q885,260 895,275 Q888,287 875,283 Q865,275 870,265 Z",
  // Japan
  "M895,138 Q910,132 918,150 Q912,172 895,168 Q886,155 895,138 Z",
  // Australia
  "M830,335 Q870,325 910,342 Q928,362 916,388 Q890,402 855,397 Q825,387 818,367 Q815,345 830,335 Z",
  // New Zealand
  "M935,400 Q947,392 953,406 Q948,420 938,416 Q932,408 935,400 Z",
  // UK
  "M463,95 Q472,90 478,103 Q472,115 461,110 Q458,102 463,95 Z",
  // Madagascar
  "M620,310 Q628,308 632,325 Q628,340 620,335 Q616,322 620,310 Z",
];

function PrayerWorldMapImpl({ pins, onSelect, onPlace, placedPin }: Props) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);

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
        onMouseLeave={() => setHover(null)}
        className={"h-auto w-full select-none text-foreground " + (onPlace ? "cursor-crosshair" : "")}
        role="img"
        aria-label="World prayer map"
      >
        <defs>
          <linearGradient id="ocean-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--muted)" stopOpacity="0.5" />
            <stop offset="100%" stopColor="var(--muted)" stopOpacity="0.2" />
          </linearGradient>
          <radialGradient id="land-grad" cx="50%" cy="40%" r="60%">
            <stop offset="0%" stopColor="var(--foreground)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--foreground)" stopOpacity="0.34" />
          </radialGradient>
          <pattern id="dotgrid" x="0" y="0" width="14" height="14" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="0.7" fill="currentColor" opacity="0.18" />
          </pattern>
        </defs>

        <rect width={W} height={H} fill="url(#ocean-grad)" />
        <rect width={W} height={H} fill="url(#dotgrid)" />

        {/* graticule */}
        <g stroke="currentColor" strokeOpacity="0.08" strokeWidth="0.6">
          {[100, 200, 300, 400].map((y) => (
            <line key={`h${y}`} x1="0" y1={y} x2={W} y2={y} />
          ))}
          {[200, 400, 600, 800].map((x) => (
            <line key={`v${x}`} x1={x} y1="0" x2={x} y2={H} />
          ))}
          <line x1="0" y1={H / 2} x2={W} y2={H / 2} strokeOpacity="0.18" strokeDasharray="3 3" />
        </g>

        <g fill="url(#land-grad)" stroke="currentColor" strokeOpacity="0.35" strokeWidth="0.6">
          {CONTINENTS.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>

        <g>
          {pins.map((p) => {
            const { x, y } = project(p.lat, p.lng);
            const color = categoryColor(p.category);
            return (
              <g
                key={p.id}
                onClick={(e) => {
                  if (!onSelect) return;
                  e.stopPropagation();
                  onSelect(p.id);
                }}
                style={{ cursor: onSelect ? "pointer" : "default" }}
              >
                <circle cx={x} cy={y} r={12} fill={color} fillOpacity="0.3" className="animate-selah-pulse" />
                <circle cx={x} cy={y} r={4.5} fill={color} stroke="var(--background)" strokeWidth={1.5} />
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
      </svg>
      {onPlace && (
        <p className="text-[11px] text-center text-muted-foreground pt-2">
          Tap anywhere on the map to drop a prayer pin.
        </p>
      )}
    </div>
  );
}

export const PrayerWorldMap = memo(PrayerWorldMapImpl);
