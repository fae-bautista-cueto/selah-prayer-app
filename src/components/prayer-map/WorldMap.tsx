import { useId, useRef } from "react";

type Point = { id: string; lat: number; lng: number };

type Props = {
  points: Point[];
  onSelect?: (id: string) => void;
  /** When provided, clicking the map calls this with lat/lng. */
  onPlace?: (lat: number, lng: number) => void;
  /** Optional pin to render (e.g. the user's chosen location). */
  pin?: { lat: number; lng: number } | null;
};

const W = 800;
const H = 400;

function project(lat: number, lng: number) {
  const x = ((lng + 180) / 360) * W;
  const y = ((90 - lat) / 180) * H;
  return { x, y };
}

function unproject(x: number, y: number) {
  const lng = (x / W) * 360 - 180;
  const lat = 90 - (y / H) * 180;
  return { lat, lng };
}

const CONTINENT_PATHS = [
  "M120 95 Q100 70 140 60 Q200 50 230 80 Q255 110 240 145 Q210 175 175 170 Q140 155 130 130 Z",
  "M205 175 Q220 195 235 215 Q225 225 215 215 Q200 200 200 185 Z",
  "M255 215 Q280 200 295 230 Q305 280 285 320 Q260 345 245 320 Q235 275 250 235 Z",
  "M395 90 Q420 75 450 85 Q470 100 460 120 Q435 130 410 120 Q395 110 395 95 Z",
  "M410 145 Q450 135 480 160 Q495 215 470 270 Q445 295 425 275 Q405 230 405 175 Z",
  "M475 75 Q540 60 620 80 Q670 105 660 145 Q615 175 555 165 Q500 150 480 120 Z",
  "M555 165 Q580 175 600 205 Q585 225 565 215 Q550 195 555 170 Z",
  "M620 270 Q660 260 695 275 Q700 300 670 310 Q635 305 620 290 Z",
];

export function WorldMap({ points, onSelect, onPlace, pin }: Props) {
  const gradId = useId();
  const svgRef = useRef<SVGSVGElement | null>(null);

  function handleClick(e: React.MouseEvent<SVGSVGElement>) {
    if (!onPlace || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    const { lat, lng } = unproject(x, y);
    onPlace(
      Math.round(lat * 10) / 10,
      Math.round(lng * 10) / 10,
    );
  }

  const pinPos = pin ? project(pin.lat, pin.lng) : null;

  return (
    <div className="w-full">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        onClick={handleClick}
        className={"h-auto w-full text-foreground/25 " + (onPlace ? "cursor-crosshair" : "")}
        role="img"
        aria-label="World prayer map"
      >
        <defs>
          <radialGradient id={gradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.9" />
            <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width={W} height={H} fill="transparent" />

        <g stroke="currentColor" strokeOpacity="0.12" strokeWidth="0.5">
          {[100, 200, 300].map((y) => (
            <line key={`h${y}`} x1="0" y1={y} x2={W} y2={y} />
          ))}
          {[200, 400, 600].map((x) => (
            <line key={`v${x}`} x1={x} y1="0" x2={x} y2={H} />
          ))}
        </g>

        <g fill="currentColor" fillOpacity="0.22">
          {CONTINENT_PATHS.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>

        <g>
          {points.map((p) => {
            const { x, y } = project(p.lat, p.lng);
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
                <circle cx={x} cy={y} r={14} fill="var(--prayer)" fillOpacity="0.35" className="animate-selah-pulse" />
                <circle cx={x} cy={y} r={4} fill="var(--prayer)" stroke="var(--background)" strokeWidth={2} />
              </g>
            );
          })}

          {pinPos && (
            <g style={{ pointerEvents: "none" }}>
              <circle cx={pinPos.x} cy={pinPos.y} r={18} fill="var(--success)" fillOpacity="0.35" className="animate-selah-pulse" />
              <circle cx={pinPos.x} cy={pinPos.y} r={6} fill="var(--success)" stroke="var(--background)" strokeWidth={2} />
            </g>
          )}
        </g>
      </svg>
    </div>
  );
}
