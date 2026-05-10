import { useId } from "react";

type Point = { id: string; lat: number; lng: number };

type Props = {
  points: Point[];
  onSelect: (id: string) => void;
};

const W = 800;
const H = 400;

function project(lat: number, lng: number) {
  const x = ((lng + 180) / 360) * W;
  const y = ((90 - lat) / 180) * H;
  return { x, y };
}

// Simplified continent silhouettes (equirectangular). Decorative — not geographically precise.
const CONTINENT_PATHS = [
  // North America
  "M120 95 Q100 70 140 60 Q200 50 230 80 Q255 110 240 145 Q210 175 175 170 Q140 155 130 130 Z",
  // Central America
  "M205 175 Q220 195 235 215 Q225 225 215 215 Q200 200 200 185 Z",
  // South America
  "M255 215 Q280 200 295 230 Q305 280 285 320 Q260 345 245 320 Q235 275 250 235 Z",
  // Europe
  "M395 90 Q420 75 450 85 Q470 100 460 120 Q435 130 410 120 Q395 110 395 95 Z",
  // Africa
  "M410 145 Q450 135 480 160 Q495 215 470 270 Q445 295 425 275 Q405 230 405 175 Z",
  // Asia
  "M475 75 Q540 60 620 80 Q670 105 660 145 Q615 175 555 165 Q500 150 480 120 Z",
  // Southeast Asia / India
  "M555 165 Q580 175 600 205 Q585 225 565 215 Q550 195 555 170 Z",
  // Australia
  "M620 270 Q660 260 695 275 Q700 300 670 310 Q635 305 620 290 Z",
];

export function WorldMap({ points, onSelect }: Props) {
  const gradId = useId();

  return (
    <div className="w-full">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto"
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

        {/* Soft graticule */}
        <g stroke="currentColor" strokeOpacity="0.05" strokeWidth="0.5">
          {[100, 200, 300].map((y) => (
            <line key={`h${y}`} x1="0" y1={y} x2={W} y2={y} />
          ))}
          {[200, 400, 600].map((x) => (
            <line key={`v${x}`} x1={x} y1="0" x2={x} y2={H} />
          ))}
        </g>

        {/* Continents */}
        <g fill="currentColor" fillOpacity="0.07">
          {CONTINENT_PATHS.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>

        {/* Prayer points */}
        <g>
          {points.map((p) => {
            const { x, y } = project(p.lat, p.lng);
            return (
              <g
                key={p.id}
                onClick={() => onSelect(p.id)}
                style={{ cursor: "pointer" }}
              >
                <circle cx={x} cy={y} r={14} fill={`url(#${gradId})`} className="animate-pulse-soft" />
                <circle cx={x} cy={y} r={3.5} fill="var(--primary)" />
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
