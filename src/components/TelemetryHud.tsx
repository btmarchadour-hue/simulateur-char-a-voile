import React from 'react';
import { AlertTriangle, MapPin, RotateCcw, Waves, Wind } from 'lucide-react';
import { SAND_TYPE_PRESETS } from '../sim/catalog';
import { formatCompassCardinal } from '../sim/realWind';
import type { SimTelemetry, SpeedUnit, SpotLiveWeather, SpotSpec } from '../sim/types';

interface TelemetryHudProps {
  telemetry: SimTelemetry;
  speedUnit: SpeedUnit;
  activeSpot: SpotSpec;
  spotWeather: SpotLiveWeather;
  usingTestBreeze: boolean;
  onToggleUnit: () => void;
  onOpenSpots: () => void;
  onEnableTestBreeze: () => void;
  onJumpToWindiestSpot: () => void;
  onRightYacht: () => void;
}

export const TelemetryHud: React.FC<TelemetryHudProps> = ({
  telemetry,
  speedUnit,
  activeSpot,
  spotWeather,
  usingTestBreeze,
  onToggleUnit,
  onOpenSpots,
  onEnableTestBreeze,
  onJumpToWindiestSpot,
  onRightYacht,
}) => {
  const speedValue =
    speedUnit === 'kmh' ? telemetry.speedKmh.toFixed(0) : telemetry.speedKts.toFixed(1);
  const speedUnitLabel = speedUnit === 'kmh' ? 'km/h' : 'nds';

  const twCompassRel = telemetry.trueWindFromDeg - telemetry.headingDeg;
  const awCompassRel = telemetry.apparentWindRelDeg;
  const sandPreset = SAND_TYPE_PRESETS[telemetry.sandType];
  const isCalmRealWind = !usingTestBreeze && spotWeather.windKts < 6.5;

  return (
    <>
      {/* Top-Left Compact Virtual Regatta Instrument Cluster */}
      <aside
        aria-label="Instruments de vitesse et de vent"
        className="fixed top-[60px] left-3.5 z-10 w-[236px] bg-[#0b121e]/92 border border-white/12 rounded-xl p-3 text-slate-100 pointer-events-auto select-none"
      >
        {/* Spot & Sand quick header */}
        <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-white/10">
          <button
            type="button"
            onClick={onOpenSpots}
            className="flex items-center gap-1.5 text-left min-w-0 cursor-pointer group"
            title="Changer de spot ou de sable"
          >
            <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-hidden="true" />
            <span className="text-xs font-semibold text-white truncate group-hover:text-sky-300 transition-colors">
              {activeSpot.name}
            </span>
          </button>
          <span className="text-[10px] font-medium text-slate-400 whitespace-nowrap shrink-0">
            {usingTestBreeze ? 'Brise test' : spotWeather.isLive ? 'Vent réel' : 'Estimé'}
          </span>
        </div>

        {/* Hero Yacht Speed + Mini Wind Compass */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onToggleUnit}
            title="Cliquer pour basculer entre km/h et nœuds (nds)"
            className="text-left cursor-pointer group"
          >
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Vitesse char
            </div>
            <div className="flex items-baseline gap-1 mt-0.5">
              <span className="font-display font-mono-tabular text-[34px] leading-none font-bold text-white group-hover:text-sky-300 transition-colors">
                {speedValue}
              </span>
              <span className="text-xs font-semibold text-sky-300">{speedUnitLabel}</span>
            </div>
          </button>

          {/* Compact Dual-Wind Compass (Blue = True Wind, Cyan = Apparent Wind) */}
          <div className="relative w-14 h-14 shrink-0" title="Bleu : Vent réel · Cyan : Vent apparent">
            <svg viewBox="0 0 100 100" className="w-full h-full">
              <circle
                cx="50"
                cy="50"
                r="44"
                fill="#0f172a"
                stroke="rgba(255,255,255,0.16)"
                strokeWidth="2"
              />
              {/* Yacht centerline silhouette */}
              <path
                d="M50 30 L56 58 L50 54 L44 58 Z"
                fill="rgba(255,255,255,0.28)"
              />
              {/* True wind arrow (Blue) */}
              <g transform={`rotate(${twCompassRel} 50 50)`}>
                <line x1="50" y1="8" x2="50" y2="25" stroke="#3b82f6" strokeWidth="3.5" strokeLinecap="round" />
                <polygon points="50,30 44,21 56,21" fill="#3b82f6" />
              </g>
              {/* Apparent wind arrow (Cyan) */}
              <g transform={`rotate(${awCompassRel} 50 50)`}>
                <line x1="50" y1="10" x2="50" y2="27" stroke="#22d3ee" strokeWidth="3" strokeLinecap="round" />
                <polygon points="50,32 45,23 55,23" fill="#22d3ee" />
              </g>
            </svg>
          </div>
        </div>

        {/* True Wind & Apparent Wind Side-by-Side Readouts */}
        <div className="mt-2.5 grid grid-cols-2 gap-1.5">
          <div className="rounded-lg bg-slate-900/90 border border-white/8 px-2.5 py-1.5">
            <div className="flex items-center gap-1 text-[10px] font-semibold text-blue-300">
              <span className="w-2 h-2 rounded-sm bg-blue-500 shrink-0" />
              Vent réel
            </div>
            <div className="font-mono-tabular text-sm font-bold text-white mt-0.5">
              {telemetry.trueWindKts.toFixed(1)}{' '}
              <span className="text-[10px] font-normal text-slate-400">
                nds {formatCompassCardinal(telemetry.trueWindFromDeg)}
              </span>
            </div>
          </div>

          <div className="rounded-lg bg-slate-900/90 border border-white/8 px-2.5 py-1.5">
            <div className="flex items-center gap-1 text-[10px] font-semibold text-cyan-300">
              <span className="w-2 h-2 rounded-sm bg-cyan-400 shrink-0" />
              Vent apparent
            </div>
            <div className="font-mono-tabular text-sm font-bold text-white mt-0.5">
              {telemetry.apparentWindKts.toFixed(1)}{' '}
              <span className="text-[10px] font-normal text-slate-400">nds</span>
            </div>
          </div>
        </div>

        {/* Footer: Allure + Sand type */}
        <div className="mt-2 pt-2 border-t border-white/10 flex items-center justify-between text-[11px]">
          <span className="text-slate-300 font-medium">{telemetry.pointOfSail}</span>
          <button
            type="button"
            onClick={onOpenSpots}
            className="text-amber-300 hover:text-amber-200 font-semibold cursor-pointer"
          >
            Sable : {sandPreset.shortLabel}
          </button>
        </div>

        {/* Helpful notice when real spot currently has very low wind */}
        {isCalmRealWind && (
          <div className="mt-2.5 p-2 rounded-lg bg-amber-500/15 border border-amber-400/35 text-[11px] text-amber-100 space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold text-amber-200">
              <Wind className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Vent très faible ici ({spotWeather.windKts.toFixed(0)} nds)
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onJumpToWindiestSpot}
                className="flex-1 py-1 px-2 rounded bg-sky-400 hover:bg-sky-300 text-slate-950 font-semibold text-[10px] cursor-pointer whitespace-nowrap"
              >
                Spot venté
              </button>
              <button
                type="button"
                onClick={onEnableTestBreeze}
                className="flex-1 py-1 px-2 rounded bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-[10px] cursor-pointer whitespace-nowrap"
              >
                Brise 14 nds
              </button>
            </div>
          </div>
        )}
      </aside>

      {/* Proactive Terrain & Water Proximity Warning (soft sand, bâche, sea edge, dune) */}
      {!telemetry.capsized && telemetry.hazardAlert.severity !== 'none' && (
        <div
          role="status"
          className={`fixed top-[68px] left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2.5 shadow-lg pointer-events-auto ${
            telemetry.hazardAlert.kind === 'water' || telemetry.hazardAlert.kind === 'bache'
              ? 'bg-sky-950/95 border-sky-400/60 text-sky-100'
              : 'bg-amber-950/95 border-amber-400/60 text-amber-100'
          }`}
        >
          {telemetry.hazardAlert.kind === 'water' || telemetry.hazardAlert.kind === 'bache' ? (
            <Waves className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
          )}
          <div className="leading-tight">
            <div className="font-bold">{telemetry.hazardAlert.label}</div>
            <div className="text-[11px] opacity-90 font-normal">{telemetry.hazardAlert.advice}</div>
          </div>
          {telemetry.surface === 'mer' && (
            <button
              type="button"
              onClick={onRightYacht}
              className="ml-1 px-2.5 py-1 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-[11px] cursor-pointer whitespace-nowrap"
            >
              Redresser
            </button>
          )}
        </div>
      )}

      {/* Simple Capsize Recovery Card */}
      {telemetry.capsized && (
        <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 w-[300px] bg-[#0b121e]/95 border border-rose-400/50 rounded-2xl p-5 text-center pointer-events-auto">
          <AlertTriangle className="w-8 h-8 text-amber-400 mx-auto mb-2" aria-hidden="true" />
          <h2 className="font-display text-base font-bold text-white">Le char a basculé</h2>
          <p className="text-xs text-slate-300 mt-1">
            Dans une rafale, choque la voile ou prends une surface de voile plus petite.
          </p>
          <button
            type="button"
            onClick={onRightYacht}
            className="mt-4 w-full py-2 px-4 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            Redresser le char (R)
          </button>
        </div>
      )}
    </>
  );
};
