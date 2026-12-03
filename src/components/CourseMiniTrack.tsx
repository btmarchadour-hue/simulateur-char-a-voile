import React, { useMemo, useState } from 'react';
import { Map as MapIcon } from 'lucide-react';
import type { CourseMark } from '../sim/types';

export interface MiniTrackRacer {
  id: string;
  x: number;
  z: number;
  hullColor: string;
}

interface CourseMiniTrackProps {
  courseMarks: CourseMark[];
  nextMarkIndex: number;
  playerX: number;
  playerZ: number;
  playerHeadingDeg: number;
  hullColor: string;
  windFromDeg: number;
  currentLap?: number;
  totalLaps?: number;
  isTimedRace?: boolean;
  remoteRacers?: MiniTrackRacer[];
  className?: string;
}

/**
 * Compact Mario-Kart / Trackmania-inspired course silhouette radar.
 * Shows the buoy circuit outline, active target buoy, live player arrow,
 * and rival dots with zero text clutter.
 */
export const CourseMiniTrack: React.FC<CourseMiniTrackProps> = ({
  courseMarks,
  nextMarkIndex,
  playerX,
  playerZ,
  playerHeadingDeg,
  hullColor,
  windFromDeg,
  currentLap,
  totalLaps,
  isTimedRace,
  remoteRacers,
  className = '',
}) => {
  const [minimized, setMinimized] = useState(false);

  // Compute stable bounding box fitted to the course marks (with comfortable margin)
  const bounds = useMemo(() => {
    if (courseMarks.length === 0) {
      return { minX: -120, maxX: 120, minZ: -160, maxZ: 160 };
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const m of courseMarks) {
      if (m.x < minX) minX = m.x;
      if (m.x > maxX) maxX = m.x;
      if (m.z < minZ) minZ = m.z;
      if (m.z > maxZ) maxZ = m.z;
    }
    // Guarantee clean visual proportions even for straight 2-buoy banana courses
    const spanX = Math.max(110, maxX - minX);
    const spanZ = Math.max(150, maxZ - minZ);
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const padX = Math.max(38, spanX * 0.34);
    const padZ = Math.max(42, spanZ * 0.24);
    return {
      minX: cx - spanX * 0.5 - padX,
      maxX: cx + spanX * 0.5 + padX,
      minZ: cz - spanZ * 0.5 - padZ,
      maxZ: cz + spanZ * 0.5 + padZ,
    };
  }, [courseMarks]);

  if (courseMarks.length === 0) return null;

  const W = 88;
  const H = 108;
  const PAD = 11;

  // Preserve 1:1 world aspect ratio inside the SVG viewport
  const worldW = Math.max(1, bounds.maxX - bounds.minX);
  const worldH = Math.max(1, bounds.maxZ - bounds.minZ);
  const scale = Math.min((W - PAD * 2) / worldW, (H - PAD * 2) / worldH);
  const worldCx = (bounds.minX + bounds.maxX) * 0.5;
  const worldCz = (bounds.minZ + bounds.maxZ) * 0.5;

  const toSvg = (wx: number, wz: number): { sx: number; sy: number; clamped: boolean } => {
    const rawX = W * 0.5 + (wx - worldCx) * scale;
    const rawY = H * 0.5 + (wz - worldCz) * scale;
    const sx = Math.max(6, Math.min(W - 6, rawX));
    const sy = Math.max(6, Math.min(H - 6, rawY));
    return { sx, sy, clamped: sx !== rawX || sy !== rawY };
  };

  if (minimized) {
    return (
      <button
        type="button"
        onClick={() => setMinimized(false)}
        aria-label="Afficher le mini-repère du parcours"
        className={`pointer-events-auto min-h-[38px] min-w-[38px] rounded-xl bg-[#0b121e]/82 border border-white/15 text-slate-200 flex items-center justify-center cursor-pointer active:scale-95 transition-transform ${className}`}
      >
        <MapIcon className="w-4 h-4 text-amber-300" aria-hidden="true" />
      </button>
    );
  }

  const markPts = courseMarks.map((m) => toSvg(m.x, m.z));
  const playerPt = toSvg(playerX, playerZ);
  const activeIdx = Math.max(0, Math.min(courseMarks.length - 1, nextMarkIndex));
  const targetPt = markPts[activeIdx];

  // Build closed circuit path (for 2-buoy courses, add a subtle oval loop so both directions read clearly)
  let trackPath = '';
  if (markPts.length === 2) {
    const [a, b] = markPts;
    const mx = (a.sx + b.sx) * 0.5;
    const my = (a.sy + b.sy) * 0.5;
    const dx = b.sx - a.sx;
    const dy = b.sy - a.sy;
    const len = Math.max(1, Math.hypot(dx, dy));
    const nx = (-dy / len) * 11;
    const ny = (dx / len) * 11;
    trackPath = `M ${a.sx.toFixed(1)} ${a.sy.toFixed(1)} Q ${(mx + nx).toFixed(1)} ${(my + ny).toFixed(1)} ${b.sx.toFixed(1)} ${b.sy.toFixed(1)} Q ${(mx - nx).toFixed(1)} ${(my - ny).toFixed(1)} ${a.sx.toFixed(1)} ${a.sy.toFixed(1)} Z`;
  } else if (markPts.length > 2) {
    trackPath =
      markPts
        .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.sx.toFixed(1)} ${p.sy.toFixed(1)}`)
        .join(' ') + ' Z';
  }

  // Wind arrow points where the wind blows (fromDeg + 180)
  const windBlowDeg = (windFromDeg + 180) % 360;

  return (
    <button
      type="button"
      onClick={() => setMinimized(true)}
      title="Repère du parcours (toucher pour masquer)"
      aria-label="Mini-repère de position sur le parcours (toucher pour masquer)"
      className={`pointer-events-auto relative rounded-2xl bg-[#0b121e]/72 border border-white/15 p-1 shadow-lg cursor-pointer active:scale-95 transition-transform select-none ${className}`}
    >
      <svg
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        className="block overflow-visible"
        aria-hidden="true"
      >
        {/* Subtle sea edge line on the left (-X = sea) so beach orientation is intuitive */}
        <line
          x1={4}
          y1={10}
          x2={4}
          y2={H - 10}
          stroke="rgba(56,189,248,0.28)"
          strokeWidth={2}
          strokeLinecap="round"
        />

        {/* Circuit track silhouette */}
        {trackPath && (
          <path
            d={trackPath}
            fill="rgba(255,255,255,0.03)"
            stroke="rgba(226,232,240,0.34)"
            strokeWidth={2.5}
            strokeLinejoin="round"
          />
        )}

        {/* Active vector line from player to next buoy */}
        {targetPt && (
          <line
            x1={playerPt.sx}
            y1={playerPt.sy}
            x2={targetPt.sx}
            y2={targetPt.sy}
            stroke="rgba(251,191,36,0.72)"
            strokeWidth={1.6}
            strokeDasharray="3 3"
            strokeLinecap="round"
          />
        )}

        {/* Course buoys */}
        {markPts.map((pt, idx) => {
          const isStartFinish = idx === 0;
          const isNext = idx === activeIdx;
          return (
            <g key={courseMarks[idx].id}>
              {isNext && (
                <circle
                  cx={pt.sx}
                  cy={pt.sy}
                  r={7.5}
                  fill="rgba(251,191,36,0.22)"
                  stroke="#fbbf24"
                  strokeWidth={1.4}
                />
              )}
              {isStartFinish ? (
                <g transform={`translate(${pt.sx}, ${pt.sy})`}>
                  <rect
                    x={-4.5}
                    y={-4.5}
                    width={9}
                    height={9}
                    rx={2}
                    fill={isNext ? '#fbbf24' : '#ffffff'}
                    stroke="#0b121e"
                    strokeWidth={1.2}
                  />
                  <rect x={-3} y={-3} width={3} height={3} fill="#0b121e" />
                  <rect x={0} y={0} width={3} height={3} fill="#0b121e" />
                </g>
              ) : (
                <circle
                  cx={pt.sx}
                  cy={pt.sy}
                  r={isNext ? 4.2 : 3}
                  fill={isNext ? '#fbbf24' : '#94a3b8'}
                  stroke="#0b121e"
                  strokeWidth={1.2}
                />
              )}
            </g>
          );
        })}

        {/* Remote multiplayer rival dots */}
        {remoteRacers?.map((r) => {
          const rp = toSvg(r.x, r.z);
          return (
            <circle
              key={r.id}
              cx={rp.sx}
              cy={rp.sy}
              r={3.2}
              fill={r.hullColor}
              stroke="#ffffff"
              strokeWidth={1}
            />
          );
        })}

        {/* Local player directional triangle */}
        <g transform={`translate(${playerPt.sx}, ${playerPt.sy}) rotate(${playerHeadingDeg})`}>
          <polygon
            points="0,-6.5 4.8,5.2 0,2.8 -4.8,5.2"
            fill={hullColor}
            stroke="#ffffff"
            strokeWidth={1.4}
            strokeLinejoin="round"
          />
        </g>

        {/* Minimal corner wind tick (top-right inside SVG) */}
        <g transform={`translate(${W - 12}, 12) rotate(${windBlowDeg})`}>
          <path
            d="M 0,-5 L 0,4 M -2.8,1.5 L 0,4.5 L 2.8,1.5"
            fill="none"
            stroke="rgba(125,211,252,0.85)"
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </svg>

      {/* Quiet bottom-right lap indicator only when racing */}
      {isTimedRace && currentLap && totalLaps && (
        <span className="absolute bottom-1 right-1.5 font-mono-tabular text-[9px] font-extrabold text-emerald-300 leading-none pointer-events-none">
          {currentLap}/{totalLaps}
        </span>
      )}
    </button>
  );
};
