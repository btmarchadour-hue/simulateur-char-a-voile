import React from 'react';
import type { PolarPoint } from '../sim/types';

interface PolarChartProps {
  points: PolarPoint[];
  currentTwaDeg: number;
  currentSpeedKmh: number;
}

export const PolarChart: React.FC<PolarChartProps> = ({
  points,
  currentTwaDeg,
  currentSpeedKmh,
}) => {
  const maxSpeed = Math.max(45, ...points.map((p) => p.speedKmh));
  const cx = 24;
  const cy = 62;
  const radius = 52;

  // Build half-circle polar curve (0 deg = top / upwind, 90 deg = right / beam reach, 180 deg = bottom / downwind)
  const pathPoints = points.map((pt) => {
    const rad = (pt.twaDeg * Math.PI) / 180;
    const r = (pt.speedKmh / maxSpeed) * radius;
    const px = cx + Math.sin(rad) * r;
    const py = cy - Math.cos(rad) * r;
    return `${px.toFixed(1)},${py.toFixed(1)}`;
  });

  const liveRad = (Math.min(180, Math.max(0, currentTwaDeg)) * Math.PI) / 180;
  const liveR = Math.min(radius, (currentSpeedKmh / maxSpeed) * radius);
  const liveX = cx + Math.sin(liveRad) * liveR;
  const liveY = cy - Math.cos(liveRad) * liveR;

  const peakPoint = points.reduce(
    (best, p) => (p.speedKmh > best.speedKmh ? p : best),
    points[0] ?? { twaDeg: 90, speedKmh: 0, speedKts: 0, heelDeg: 0 },
  );

  return (
    <div className="flex items-center gap-3">
      <svg
        viewBox="0 0 92 124"
        className="w-[84px] h-[112px] shrink-0"
        aria-label="Diagramme polaire de vitesse"
      >
        {/* Concentric speed arcs */}
        {[0.33, 0.66, 1].map((frac) => (
          <path
            key={frac}
            d={`M ${cx} ${cy - radius * frac} A ${radius * frac} ${radius * frac} 0 0 1 ${cx} ${
              cy + radius * frac
            }`}
            fill="none"
            stroke="rgba(148,163,184,0.22)"
            strokeWidth="1"
          />
        ))}
        {/* Vertical wind axis & 90 deg beam reach line */}
        <line
          x1={cx}
          y1={cy - radius}
          x2={cx}
          y2={cy + radius}
          stroke="rgba(148,163,184,0.3)"
          strokeWidth="1"
        />
        <line
          x1={cx}
          y1={cy}
          x2={cx + radius}
          y2={cy}
          stroke="rgba(148,163,184,0.22)"
          strokeWidth="1"
          strokeDasharray="2 2"
        />
        {/* Labels */}
        <text x={cx + 3} y={10} fill="#94a3b8" fontSize="7">
          0°
        </text>
        <text x={cx + radius - 6} y={cy - 3} fill="#94a3b8" fontSize="7">
          90°
        </text>
        <text x={cx + 3} y={121} fill="#94a3b8" fontSize="7">
          180°
        </text>

        {/* Theoretical Polar Curve */}
        {pathPoints.length > 1 && (
          <polyline
            fill="rgba(56,189,248,0.16)"
            stroke="#38bdf8"
            strokeWidth="2"
            strokeLinejoin="round"
            points={`${cx},${cy} ${pathPoints.join(' ')} ${cx},${cy}`}
          />
        )}

        {/* Current Yacht Operating Point */}
        <circle cx={liveX} cy={liveY} r="3.5" fill="#f59e0b" stroke="#0b121e" strokeWidth="1" />
      </svg>

      <div className="text-[11px] space-y-1">
        <div className="font-semibold text-white">Polaire théorique</div>
        <div className="text-slate-400">
          Vmax :{' '}
          <strong className="font-mono-tabular text-sky-300">
            {peakPoint.speedKmh.toFixed(0)} km/h
          </strong>{' '}
          à {peakPoint.twaDeg}°
        </div>
        <div className="text-slate-400">
          Actuel :{' '}
          <strong className="font-mono-tabular text-amber-300">
            {currentSpeedKmh.toFixed(0)} km/h
          </strong>{' '}
          à {Math.round(currentTwaDeg)}°
        </div>
      </div>
    </div>
  );
};
