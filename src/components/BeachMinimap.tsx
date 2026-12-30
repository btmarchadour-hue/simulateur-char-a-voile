import React, { useEffect, useRef } from 'react';
import { Compass, Flag, Play, Square, Timer } from 'lucide-react';
import { BEACH_BOUNDS, computeOrangeZoneGeometry } from '../sim/catalog';
import { getWindSpeedHex, sampleWindFieldAt } from '../sim/physics';
import { formatCompassCardinal } from '../sim/realWind';
import type { CourseMark, SimTelemetry, WindConfig } from '../sim/types';
import { formatChrono } from './RaceChronoOverlay';
import type { QuickCourseMode } from './WelcomeOverlay';

interface BeachMinimapProps {
  telemetry: SimTelemetry;
  windConfig: WindConfig;
  timeSec: number;
  hullColor: string;
  courseMode: QuickCourseMode;
  courseMarks: CourseMark[];
  nextMarkIndex: number;
  chronoLaps: number;
  bestCourseTimeSec: number | null;
  onSelectCourseMode: (mode: QuickCourseMode) => void;
  onChangeChronoLaps: (laps: number) => void;
  onStartChrono: () => void;
  onStopChrono: () => void;
  remoteRacers?: Array<{ id: string; x: number; z: number; hullColor: string }>;
}

const MAP_W = 204;
const MAP_H = 148;
// World coordinate window shown on global tactical map
const WORLD_X_MIN = -145;
const WORLD_X_MAX = 145;
const WORLD_Z_MIN = -260;
const WORLD_Z_MAX = 260;

function worldToMap(wx: number, wz: number): [number, number] {
  // Orient beach horizontally or vertically? Vertical matches the beach corridor naturally (Sea left, Dunes right, North up!)
  const nx = (wx - WORLD_X_MIN) / (WORLD_X_MAX - WORLD_X_MIN);
  const nz = (wz - WORLD_Z_MIN) / (WORLD_Z_MAX - WORLD_Z_MIN);
  return [nx * MAP_W, nz * MAP_H];
}

export const BeachMinimap: React.FC<BeachMinimapProps> = ({
  telemetry,
  windConfig,
  timeSec,
  hullColor,
  courseMode,
  courseMarks,
  nextMarkIndex,
  chronoLaps,
  bestCourseTimeSec,
  onSelectCourseMode,
  onChangeChronoLaps,
  onStartChrono,
  onStopChrono,
  remoteRacers,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const trailRef = useRef<Array<{ x: number; z: number }>>([]);
  const lastDrawMsRef = useRef<number>(0);

  // Record GPS wake trail
  useEffect(() => {
    const trail = trailRef.current;
    const last = trail[trail.length - 1];
    if (!last || Math.hypot(telemetry.x - last.x, telemetry.z - last.z) >= 5) {
      trail.push({ x: telemetry.x, z: telemetry.z });
      if (trail.length > 65) trail.shift();
    }
  }, [telemetry.x, telemetry.z]);

  useEffect(() => {
    const now = performance.now();
    if (now - lastDrawMsRef.current < 90) return;
    lastDrawMsRef.current = now;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, MAP_W, MAP_H);

    // 1. Background geography: Ocean (left) -> Beach (center) -> Dunes (right)
    const [seaEdgePx] = worldToMap(BEACH_BOUNDS.seaEdgeX, 0);
    const [softSandPx] = worldToMap(BEACH_BOUNDS.softSandStartX, 0);
    const [duneEdgePx] = worldToMap(BEACH_BOUNDS.duneEdgeX, 0);

    // Ocean
    ctx.fillStyle = '#0c4a6e';
    ctx.fillRect(0, 0, seaEdgePx, MAP_H);
    // Shoreline surf line
    ctx.fillStyle = 'rgba(224, 242, 254, 0.45)';
    ctx.fillRect(seaEdgePx - 2, 0, 2.5, MAP_H);

    // Main firm beach
    ctx.fillStyle = '#b9a37f';
    ctx.fillRect(seaEdgePx, 0, softSandPx - seaEdgePx, MAP_H);

    // Soft upper sand
    ctx.fillStyle = '#c8b38c';
    ctx.fillRect(softSandPx, 0, duneEdgePx - softSandPx, MAP_H);

    // Dunes
    ctx.fillStyle = '#536847';
    ctx.fillRect(duneEdgePx, 0, MAP_W - duneEdgePx, MAP_H);

    // 2. Live Tactical Gust Corridors ("Risées") & Directional Wind Arrows + Speeds
    const cols = 10;
    const rows = 10;
    const cellW = (duneEdgePx - seaEdgePx) / cols;
    const cellH = MAP_H / rows;

    for (let r = 0; r < rows; r++) {
      const wz = WORLD_Z_MIN + ((r + 0.5) / rows) * (WORLD_Z_MAX - WORLD_Z_MIN);
      for (let c = 0; c < cols; c++) {
        const wx =
          BEACH_BOUNDS.seaEdgeX +
          ((c + 0.5) / cols) * (BEACH_BOUNDS.duneEdgeX - BEACH_BOUNDS.seaEdgeX);
        const sample = sampleWindFieldAt(wx, wz, timeSec, windConfig, telemetry.terrainId, 0);
        const [px, py] = worldToMap(wx, wz);

        if (sample.deltaKts >= 1.2 || sample.speedKts >= 16) {
          ctx.fillStyle =
            sample.speedKts >= 21 || sample.deltaKts >= 4.0
              ? 'rgba(245, 158, 11, 0.34)'
              : 'rgba(16, 185, 129, 0.28)';
          ctx.fillRect(px - cellW * 0.55, py - cellH * 0.55, cellW * 1.1, cellH * 1.1);
        }

        // Directional wind arrows on a clean staggered grid using unified color scale
        if ((r + c) % 2 === 0) {
          const isStrong = sample.speedKts >= 20;
          const isGust = sample.speedKts >= 14.5;
          const arrowColor = getWindSpeedHex(sample.speedKts);

          const len = Math.max(5.0, Math.min(9.0, 4.4 + sample.speedKts * 0.19));
          const dx = sample.dirX;
          const dz = sample.dirZ;
          const tipX = px + dx * len * 0.55;
          const tipY = py + dz * len * 0.55;
          const tailX = px - dx * len * 0.45;
          const tailY = py - dz * len * 0.45;
          const perpX = -dz;
          const perpY = dx;
          const headBack = 2.8;
          const headHalfW = 2.0;

          ctx.strokeStyle = arrowColor;
          ctx.lineWidth = isStrong ? 1.5 : isGust ? 1.3 : 1.1;
          ctx.beginPath();
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(tipX, tipY);
          ctx.stroke();

          ctx.fillStyle = arrowColor;
          ctx.beginPath();
          ctx.moveTo(tipX, tipY);
          ctx.lineTo(tipX - dx * headBack + perpX * headHalfW, tipY - dz * headBack + perpY * headHalfW);
          ctx.lineTo(tipX - dx * headBack - perpX * headHalfW, tipY - dz * headBack - perpY * headHalfW);
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    // 3. Course Legs, ISRR Orange Zones & Buoys
    if (courseMode !== 'free' && courseMarks.length > 0) {
      // 3a. ISRR-2019 Orange Zones (trapezoids + orange/blue impassable line [IM, TM])
      courseMarks.forEach((mark, idx) => {
        if (!mark.orangeZone) return;
        const oz = computeOrangeZoneGeometry(courseMarks, idx);
        if (!oz) return;

        ctx.save();
        ctx.beginPath();
        oz.polygon.forEach((pt, pIdx) => {
          const [px, py] = worldToMap(pt.x, pt.z);
          if (pIdx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.closePath();
        ctx.fillStyle = 'rgba(249, 115, 22, 0.30)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(251, 146, 60, 0.88)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Impassable line [IM, TM] highlighted in bold orange/blue
        const [imX, imY] = worldToMap(oz.im.x, oz.im.z);
        const [tmX, tmY] = worldToMap(oz.tm.x, oz.tm.z);
        ctx.strokeStyle = '#f97316';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(imX, imY);
        ctx.lineTo(tmX, tmY);
        ctx.stroke();

        ctx.setLineDash([2.5, 2.5]);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(imX, imY);
        ctx.lineTo(tmX, tmY);
        ctx.stroke();
        ctx.restore();
      });

      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      courseMarks.forEach((m, idx) => {
        const [mx, my] = worldToMap(m.x, m.z);
        if (idx === 0) ctx.moveTo(mx, my);
        else ctx.lineTo(mx, my);
      });
      if (courseMarks.length > 2) {
        const [sx, sy] = worldToMap(courseMarks[0].x, courseMarks[0].z);
        ctx.lineTo(sx, sy);
      }
      ctx.stroke();
      ctx.restore();

      courseMarks.forEach((mark, idx) => {
        const [mx, my] = worldToMap(mark.x, mark.z);
        const isTarget = idx === nextMarkIndex;
        ctx.beginPath();
        ctx.arc(mx, my, isTarget ? 4.4 : 3.1, 0, Math.PI * 2);
        ctx.fillStyle = mark.kind === 'start' ? '#38bdf8' : isTarget ? '#10b981' : '#f59e0b';
        ctx.fill();
        ctx.lineWidth = 1.2;
        ctx.strokeStyle = '#0f172a';
        ctx.stroke();

        if (isTarget) {
          ctx.beginPath();
          ctx.arc(mx, my, 7.2, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(16, 185, 129, 0.85)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      });
    }

    // 4. Player GPS Wake Trail
    const trail = trailRef.current;
    if (trail.length > 1) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      trail.forEach((pt, idx) => {
        const [tx, ty] = worldToMap(pt.x, pt.z);
        if (idx === 0) ctx.moveTo(tx, ty);
        else ctx.lineTo(tx, ty);
      });
      ctx.stroke();
    }

    // 4b. Remote Multiplayer Rival Yachts
    if (remoteRacers && remoteRacers.length > 0) {
      for (const r of remoteRacers) {
        const rxC = Math.max(WORLD_X_MIN + 8, Math.min(WORLD_X_MAX - 8, r.x));
        const rzC = Math.max(WORLD_Z_MIN + 14, Math.min(WORLD_Z_MAX - 14, r.z));
        const [rx, ry] = worldToMap(rxC, rzC);
        ctx.beginPath();
        ctx.arc(rx, ry, 3.6, 0, Math.PI * 2);
        ctx.fillStyle = r.hullColor || '#10b981';
        ctx.fill();
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      }
    }

    // 5. Player Yacht Directional Chevron (clamped inside map frame so never lost!)
    const clampedX = Math.max(WORLD_X_MIN + 8, Math.min(WORLD_X_MAX - 8, telemetry.x));
    const clampedZ = Math.max(WORLD_Z_MIN + 14, Math.min(WORLD_Z_MAX - 14, telemetry.z));
    const [px, py] = worldToMap(clampedX, clampedZ);
    const hRad = (telemetry.headingDeg * Math.PI) / 180;

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(hRad);
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(4.6, 5.2);
    ctx.lineTo(0, 2.6);
    ctx.lineTo(-4.6, 5.2);
    ctx.closePath();
    ctx.fillStyle = hullColor || '#0284c7';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.restore();

    // Subtle geography labels
    ctx.font = '600 8px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = 'rgba(224, 242, 254, 0.78)';
    ctx.fillText('MER', 4, 11);
    ctx.fillStyle = 'rgba(241, 245, 249, 0.75)';
    ctx.fillText('DUNES', Math.min(MAP_W - 30, duneEdgePx + 3), 11);
  }, [telemetry, windConfig, timeSec, hullColor, courseMode, courseMarks, nextMarkIndex, remoteRacers]);

  const windDelta = telemetry.trueWindKts - windConfig.speedKts;
  const inGust = windDelta >= 1.2;

  return (
    <aside
      aria-label="Carte globale de la plage et des risées"
      className="fixed top-[60px] right-3.5 z-10 w-[216px] bg-[#0b121e]/94 border border-white/12 rounded-xl p-2 text-slate-100 pointer-events-auto select-none"
    >
      {/* Header: Location & Live Wind */}
      <div className="flex items-center justify-between gap-1.5 px-0.5 pb-1.5">
        <span className="text-[11px] font-bold text-white flex items-center gap-1">
          <Compass className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-hidden="true" />
          Carte & Risées
        </span>
        <span
          className={`font-mono-tabular text-[10px] font-bold ${
            inGust ? 'text-emerald-300' : 'text-sky-300'
          }`}
        >
          {formatCompassCardinal(telemetry.trueWindFromDeg)} · {telemetry.trueWindKts.toFixed(0)} nds
        </span>
      </div>

      {/* Global Beach Radar Canvas */}
      <div className="relative rounded-lg overflow-hidden border border-white/12 bg-slate-950">
        <canvas
          ref={canvasRef}
          width={MAP_W}
          height={MAP_H}
          className="block w-full h-[142px]"
        />
        {inGust && (
          <div className="absolute bottom-1 left-1 right-1 text-center text-[9px] font-bold text-emerald-200 bg-slate-950/75 rounded py-0.5">
            Dans une risée (+{windDelta.toFixed(0)} nds)
          </div>
        )}
      </div>

      {/* Quick Course Selector */}
      <div className="mt-1.5 space-y-1">
        <div className="flex items-center gap-1">
          <Flag className="w-3 h-3 text-slate-400 shrink-0 ml-0.5" aria-hidden="true" />
          {(
            [
              { id: 'free', label: 'Libre' },
              { id: 'test_2', label: '2B' },
              { id: 'test_3', label: '3B' },
              { id: 'banane', label: 'Ban.' },
              { id: 'triangle', label: 'Tri.' },
            ] as Array<{ id: QuickCourseMode; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectCourseMode(item.id)}
              className={`flex-1 py-1 rounded-md text-[10px] font-semibold transition-colors cursor-pointer ${
                courseMode === item.id
                  ? 'bg-sky-400 text-slate-950'
                  : 'bg-slate-900/90 text-slate-300 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-1">
          {(
            [
              { id: 'isrr_banane', label: 'ISRR Banane' },
              { id: 'isrr_trapeze', label: 'ISRR Trapèze' },
            ] as Array<{ id: QuickCourseMode; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectCourseMode(item.id)}
              className={`py-1 rounded-md text-[10px] font-bold border transition-colors cursor-pointer ${
                courseMode === item.id
                  ? 'bg-orange-500 text-slate-950 border-orange-400'
                  : 'bg-orange-950/35 text-orange-200 border-orange-400/25 hover:border-orange-400/55'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Lap Chrono Launcher Row (active whenever Banane or Triangle is selected) */}
      {courseMode !== 'free' && (
        <div className="mt-1.5 pt-1.5 border-t border-white/10 space-y-1.5">
          <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-0.5 bg-slate-900/90 rounded-md p-0.5 border border-white/10">
              {[1, 2, 3, 5].map((laps) => (
                <button
                  key={laps}
                  type="button"
                  onClick={() => onChangeChronoLaps(laps)}
                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold cursor-pointer transition-colors ${
                    chronoLaps === laps
                      ? 'bg-sky-400 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {laps}T
                </button>
              ))}
            </div>

            {telemetry.race.phase === 'running' || telemetry.race.phase === 'countdown' ? (
              <button
                type="button"
                onClick={onStopChrono}
                className="flex-1 py-1 px-2 rounded-md bg-rose-500/25 hover:bg-rose-500/40 text-rose-200 border border-rose-400/35 text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Square className="w-2.5 h-2.5" aria-hidden="true" />
                Stop chrono
              </button>
            ) : (
              <button
                type="button"
                onClick={onStartChrono}
                className="flex-1 py-1 px-2 rounded-md bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer transition-colors"
              >
                <Play className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                Mode Tour Chrono
              </button>
            )}
          </div>

          {bestCourseTimeSec !== null && (
            <div className="flex items-center justify-between text-[9px] text-slate-400 px-0.5">
              <span className="flex items-center gap-1">
                <Timer className="w-2.5 h-2.5 text-amber-300" aria-hidden="true" />
                Meilleur chrono
              </span>
              <span className="font-mono-tabular font-bold text-amber-300">
                {formatChrono(bestCourseTimeSec)}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Clean Wind Color Scale Footer */}
      <div className="mt-1.5 px-0.5 flex items-center justify-between text-[9px] text-slate-400">
        <span className="text-[#d4f1ff]">5</span>
        <span aria-hidden="true">·</span>
        <span className="text-sky-400">10</span>
        <span aria-hidden="true">·</span>
        <span className="text-emerald-400 font-semibold">15</span>
        <span aria-hidden="true">·</span>
        <span className="text-amber-400">20</span>
        <span aria-hidden="true">·</span>
        <span className="text-rose-400 font-semibold">26+ nds</span>
      </div>
    </aside>
  );
};
