import React from 'react';
import {
  KARTING_TRACK,
  TERRAIN_PRESETS,
  WATER_POOLS_BY_TERRAIN,
} from '../sim/catalog';
import { getWindSpeedHex, sampleWindFieldAt } from '../sim/physics';
import type { CourseMark, SimTelemetry, StopZoneConfig, WindConfig } from '../sim/types';

interface MiniBeachMapProps {
  telemetry: SimTelemetry;
  wind: WindConfig;
  showWindField: boolean;
  simTimeSec: number;
  marks: CourseMark[];
  activeMarkIndex: number;
  stopZone: StopZoneConfig | null;
  drawerOpen: boolean;
}

export const MiniBeachMap: React.FC<MiniBeachMapProps> = ({
  telemetry,
  wind,
  showWindField,
  simTimeSec,
  marks,
  activeMarkIndex,
  stopZone,
  drawerOpen,
}) => {
  const isKarting = telemetry.terrainId === 'karting';
  const pools = WATER_POOLS_BY_TERRAIN[telemetry.terrainId];
  const terrainLabel = TERRAIN_PRESETS[telemetry.terrainId].label;

  // Map world X in [-115, 120], Z in [-370, 370] -> SVG 150 x 210
  const mapX = (wx: number) =>
    isKarting ? 75 + (wx / 100) * 65 : 18 + ((wx + 115) / 235) * 124;
  const mapY = (wz: number) =>
    isKarting ? 105 + (wz / 200) * 95 : 105 + (wz / 370) * 95;

  const yx = mapX(telemetry.x);
  const yy = mapY(telemetry.z);
  const px = mapX(telemetry.pedestrian.x);
  const py = mapY(telemetry.pedestrian.z);

  // Sample spatial wind-speed cells (gust corridors + dune wind-shadow) for tactical reading!
  const windCells: Array<{ x: number; y: number; w: number; h: number; fill: string }> = [];
  if (showWindField) {
    const cols = 8;
    const rows = 12;
    const xMin = isKarting ? -92 : -102;
    const xMax = isKarting ? 92 : 108;
    const zMin = isKarting ? -195 : -360;
    const zMax = isKarting ? 195 : 360;
    const stepX = (xMax - xMin) / cols;
    const stepZ = (zMax - zMin) / rows;

    for (let r = 0; r < rows; r++) {
      const wz = zMin + (r + 0.5) * stepZ;
      for (let c = 0; c < cols; c++) {
        const wx = xMin + (c + 0.5) * stepX;
        const sample = sampleWindFieldAt(
          wx,
          wz,
          simTimeSec,
          wind,
          telemetry.terrainId,
          telemetry.gustBoostKts,
        );
        const sx = mapX(xMin + c * stepX);
        const sy = mapY(zMin + r * stepZ);
        const sw = mapX(xMin + (c + 1) * stepX) - sx;
        const sh = mapY(zMin + (r + 1) * stepZ) - sy;
        windCells.push({
          x: sx,
          y: sy,
          w: sw + 0.4,
          h: sh + 0.4,
          fill: getWindSpeedHex(sample.speedKts),
        });
      }
    }
  }

  return (
    <aside
      aria-label="Carte plage, risées et GPS"
      style={{ right: drawerOpen ? 324 : 12 }}
      className="fixed top-[62px] z-10 w-[162px] bg-[#0b121e]/92 border border-white/12 rounded-xl p-2 text-slate-100 pointer-events-auto transition-[right] duration-200"
    >
      <div className="flex items-center justify-between text-[10px] mb-1.5">
        <span className="font-semibold text-slate-200 truncate">{terrainLabel}</span>
        <span className="text-sky-300 font-mono-tabular shrink-0">N ↑</span>
      </div>

      <svg
        viewBox="0 0 150 210"
        className="w-full h-[184px] rounded-lg border border-white/10 bg-[#0d1829]"
      >
        {isKarting ? (
          <>
            <rect x="0" y="0" width="150" height="210" fill="#234224" />
            <ellipse
              cx={mapX(0)}
              cy={mapY(0)}
              rx={(KARTING_TRACK.rxOuter / 100) * 65}
              ry={(KARTING_TRACK.rzOuter / 200) * 95}
              fill="#334155"
              stroke="#cbd5e1"
              strokeWidth="0.8"
            />
            <ellipse
              cx={mapX(0)}
              cy={mapY(0)}
              rx={(KARTING_TRACK.rxInner / 100) * 65}
              ry={(KARTING_TRACK.rzInner / 200) * 95}
              fill="#234224"
              stroke="#94a3b8"
              strokeWidth="0.7"
            />
          </>
        ) : (
          <>
            <rect x="0" y="0" width={mapX(-102)} height="210" fill="#134e6f" />
            <rect
              x={mapX(-102)}
              y="0"
              width={mapX(66) - mapX(-102)}
              height="210"
              fill="#b8a17a"
            />
            <rect x={mapX(66)} y="0" width={150 - mapX(66)} height="210" fill="#8c7a5b" />
            {pools.map((p, i) => (
              <ellipse
                key={i}
                cx={mapX(p.x)}
                cy={mapY(p.z)}
                rx={Math.max(2.5, (p.rx / 235) * 124)}
                ry={Math.max(4, (p.rz / 370) * 95)}
                fill="#1d6fa3"
                opacity={0.78}
              />
            ))}
          </>
        )}

        {/* Live Moving Wind-Speed & Gust-Corridor Grid */}
        {showWindField && (
          <g opacity={0.42}>
            {windCells.map((cell, i) => (
              <rect
                key={i}
                x={cell.x}
                y={cell.y}
                width={cell.w}
                height={cell.h}
                fill={cell.fill}
              />
            ))}
          </g>
        )}

        {/* Stop Zone */}
        {stopZone && (
          <rect
            x={mapX(stopZone.x) - 5}
            y={mapY(stopZone.z) - 6}
            width="10"
            height="12"
            fill="rgba(16,185,129,0.35)"
            stroke="#10b981"
            strokeWidth="1.2"
            transform={`rotate(${stopZone.headingDeg} ${mapX(stopZone.x)} ${mapY(stopZone.z)})`}
          />
        )}

        {/* Course Marks / Plots */}
        {marks.map((m, idx) => {
          const isTarget = idx === activeMarkIndex;
          return (
            <g key={m.id} transform={`translate(${mapX(m.x)}, ${mapY(m.z)})`}>
              <circle
                r={isTarget ? 4.4 : 3}
                fill={
                  m.kind === 'start'
                    ? '#38bdf8'
                    : isTarget
                      ? '#10b981'
                      : m.kind === 'plot'
                        ? '#f97316'
                        : '#f59e0b'
                }
                stroke="#0f172a"
                strokeWidth="0.9"
              />
            </g>
          );
        })}

        {/* Pedestrian marker if active */}
        {telemetry.pedestrian.active && (
          <circle
            cx={px}
            cy={py}
            r="3.5"
            fill="#a78bfa"
            stroke="#ffffff"
            strokeWidth="1"
          />
        )}

        {/* Yacht position + live heading */}
        <g transform={`translate(${yx}, ${yy}) rotate(${telemetry.headingDeg})`}>
          <polygon points="0,-6.5 4,4.5 0,2.5 -4,4.5" fill="#ffffff" stroke="#0284c7" strokeWidth="1" />
        </g>

        {/* Live True Wind Direction Indicator */}
        <g transform={`translate(20, 20) rotate(${telemetry.trueWindFromDeg + 180})`}>
          <circle r="11" fill="rgba(11,18,30,0.82)" stroke="rgba(56,189,248,0.55)" strokeWidth="1" />
          <line x1="0" y1="-6" x2="0" y2="6" stroke="#38bdf8" strokeWidth="2" strokeLinecap="round" />
          <polygon points="0,8 -3,3 3,3" fill="#38bdf8" />
        </g>
      </svg>

      <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-300 font-mono-tabular">
        <span>Vent {Math.round(telemetry.trueWindFromDeg)}°</span>
        <span
          className="font-bold"
          style={{ color: getWindSpeedHex(telemetry.trueWindKts) }}
        >
          {Math.round(telemetry.trueWindKts)} kts
        </span>
      </div>

      {showWindField && (
        <div className="mt-1.5 pt-1.5 border-t border-white/10 flex items-center justify-between text-[9px] font-mono-tabular text-slate-300">
          <span className="inline-flex items-center gap-0.5">
            <span className="w-2 h-2 rounded-sm bg-[#0284c7]" />
            &lt;10
          </span>
          <span className="inline-flex items-center gap-0.5">
            <span className="w-2 h-2 rounded-sm bg-[#10b981]" />
            10–15
          </span>
          <span className="inline-flex items-center gap-0.5">
            <span className="w-2 h-2 rounded-sm bg-[#f59e0b]" />
            15–21
          </span>
          <span className="inline-flex items-center gap-0.5">
            <span className="w-2 h-2 rounded-sm bg-[#ef4444]" />
            21+
          </span>
        </div>
      )}
    </aside>
  );
};
