import React from 'react';
import { Flag, Navigation, RotateCcw, Square, Timer, Trophy } from 'lucide-react';
import type { CourseMark, SimTelemetry } from '../sim/types';

interface RaceChronoOverlayProps {
  telemetry: SimTelemetry;
  courseName: string;
  courseMarks: CourseMark[];
  peakSpeedKmh: number;
  isNewBest: boolean;
  onRestartChrono: () => void;
  onStopChrono: () => void;
}

export function formatChrono(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const centis = Math.floor((safe - Math.floor(safe)) * 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

export const RaceChronoOverlay: React.FC<RaceChronoOverlayProps> = ({
  telemetry,
  courseName,
  courseMarks,
  peakSpeedKmh,
  isNewBest,
  onRestartChrono,
  onStopChrono,
}) => {
  const { race } = telemetry;

  if (race.phase === 'idle') return null;

  // Countdown Overlay (3 - 2 - 1)
  if (race.phase === 'countdown') {
    const countNum = Math.max(1, Math.ceil(race.countdownSec));
    return (
      <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 pointer-events-none text-center select-none">
        <div className="bg-[#0b121e]/94 border border-sky-400/45 rounded-2xl px-8 py-5 shadow-2xl">
          <div className="text-[11px] font-bold uppercase tracking-widest text-sky-300">
            {courseName} · {race.totalLaps} {race.totalLaps > 1 ? 'tours' : 'tour'}
          </div>
          <div className="font-display font-mono-tabular text-6xl font-extrabold text-white mt-1 leading-none">
            {countNum}
          </div>
          <div className="text-xs text-slate-300 mt-2">
            Préparez l&apos;écoute et le palonnier…
          </div>
        </div>
      </div>
    );
  }

  // Finished Summary Modal
  if (race.phase === 'finished') {
    return (
      <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 w-[340px] bg-[#0b121e]/96 border border-emerald-400/45 rounded-2xl p-5 text-slate-100 pointer-events-auto select-none shadow-2xl">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-400 shrink-0" aria-hidden="true" />
            <div>
              <h2 className="font-display text-base font-bold text-white leading-tight">
                Chrono terminé !
              </h2>
              <p className="text-[11px] text-slate-400">
                {courseName} · {race.totalLaps} {race.totalLaps > 1 ? 'tours' : 'tour'}
              </p>
            </div>
          </div>
          {isNewBest && (
            <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] font-bold uppercase tracking-wide">
              Record !
            </span>
          )}
        </div>

        {/* Total Time Hero */}
        <div className="my-4 text-center">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Temps total
          </div>
          <div className="font-display font-mono-tabular text-4xl font-extrabold text-white mt-0.5">
            {formatChrono(race.elapsedSec)}
          </div>
        </div>

        {/* Key Stats */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-slate-900/90 border border-white/10 p-2">
            <div className="text-[10px] text-slate-400">Dernier tour</div>
            <div className="font-mono-tabular text-xs font-bold text-sky-300 mt-0.5">
              {race.lastLapSec !== null ? formatChrono(race.lastLapSec) : '—'}
            </div>
          </div>
          <div className="rounded-xl bg-slate-900/90 border border-white/10 p-2">
            <div className="text-[10px] text-slate-400">Record</div>
            <div className="font-mono-tabular text-xs font-bold text-emerald-300 mt-0.5">
              {race.bestTimeSec !== null ? formatChrono(race.bestTimeSec) : '—'}
            </div>
          </div>
          <div className="rounded-xl bg-slate-900/90 border border-white/10 p-2">
            <div className="text-[10px] text-slate-400">Vitesse max</div>
            <div className="font-mono-tabular text-xs font-bold text-amber-300 mt-0.5">
              {peakSpeedKmh.toFixed(0)} km/h
            </div>
          </div>
        </div>

        <p className="text-[11px] text-slate-400 text-center mt-3">
          Votre meilleur tour est enregistré : un char fantôme apparaîtra au prochain départ pour vous mesurer à votre chrono.
        </p>

        <div className="mt-4 flex items-center gap-2">
          <button
            type="button"
            onClick={onRestartChrono}
            className="flex-1 py-2 px-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Nouveau tour
          </button>
          <button
            type="button"
            onClick={onStopChrono}
            className="py-2 px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs border border-white/10 cursor-pointer transition-colors"
          >
            Mode libre
          </button>
        </div>
      </div>
    );
  }

  // Active Running Chrono Strip (top-center under camera bar)
  const targetMark = courseMarks[race.nextMarkIndex] ?? courseMarks[0];
  let distM = 0;
  let relBearingDeg = 0;
  if (targetMark) {
    const dx = targetMark.x - telemetry.x;
    const dz = targetMark.z - telemetry.z;
    distM = Math.hypot(dx, dz);
    const targetBearingDeg = (Math.atan2(dx, -dz) * 180) / Math.PI;
    relBearingDeg = ((targetBearingDeg - telemetry.headingDeg + 540) % 360) - 180;
  }

  return (
    <div
      aria-label="Chronomètre de tour"
      className="fixed top-[98px] left-1/2 -translate-x-1/2 z-15 pointer-events-auto select-none"
    >
      <div className="flex items-center gap-3 bg-[#0b121e]/94 border border-emerald-400/35 rounded-xl px-3.5 py-1.5 text-slate-100 shadow-lg">
        {/* Live Chrono */}
        <div className="flex items-center gap-1.5">
          <Timer className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          <span className="font-display font-mono-tabular text-lg font-bold text-white tracking-tight">
            {formatChrono(race.elapsedSec)}
          </span>
        </div>

        <div className="w-px h-5 bg-white/12" />

        {/* Lap Counter */}
        <div className="flex items-center gap-1.5 text-xs">
          <Flag className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-hidden="true" />
          <span className="font-semibold text-slate-200 whitespace-nowrap">
            Tour <strong className="font-mono-tabular text-white">{race.currentLap}/{race.totalLaps}</strong>
          </span>
        </div>

        {/* Next Mark Direction & Distance (exploitable from Cockpit / Chase views!) */}
        {targetMark && (
          <>
            <div className="w-px h-5 bg-white/12" />
            <div className="flex items-center gap-1.5 text-xs">
              <Navigation
                className="w-3.5 h-3.5 text-emerald-300 shrink-0 transition-transform duration-75"
                style={{ transform: `rotate(${relBearingDeg}deg)` }}
                aria-hidden="true"
              />
              <span className="text-slate-200 font-medium whitespace-nowrap max-w-[125px] truncate">
                {targetMark.label}
              </span>
              <span className="font-mono-tabular text-emerald-300 font-bold whitespace-nowrap">
                {Math.round(distM)} m
              </span>
            </div>
          </>
        )}

        {/* Record Reference if available */}
        {race.bestTimeSec !== null && (
          <>
            <div className="hidden md:block w-px h-5 bg-white/12" />
            <div className="hidden md:flex items-center gap-1 text-[11px] text-amber-300 whitespace-nowrap">
              <Trophy className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span className="font-mono-tabular font-semibold">
                {formatChrono(race.bestTimeSec)}
              </span>
            </div>
          </>
        )}

        {/* Stop / Restart Controls */}
        <div className="flex items-center gap-1 pl-1">
          <button
            type="button"
            onClick={onRestartChrono}
            title="Relancer le chrono"
            className="p-1 rounded-md bg-slate-800/90 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onStopChrono}
            title="Arrêter le chrono"
            className="p-1 rounded-md bg-rose-500/20 hover:bg-rose-500/35 text-rose-300 cursor-pointer"
          >
            <Square className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
};
