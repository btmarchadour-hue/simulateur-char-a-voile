import React from 'react';
import { AlertTriangle, MapPin, RotateCcw, Waves, Wind } from 'lucide-react';
import { SAND_TYPE_PRESETS } from '../sim/catalog';
import { formatCompassCardinal } from '../sim/realWind';
import type { SimTelemetry, SpeedUnit, SpotLiveWeather, SpotSpec } from '../sim/types';
import { describeRelativeWind, WindVaneGauge } from './WindVaneGauge';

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
      {/* Top-Left Compact Instrument Cluster (stacked inside left HUD rail in App.tsx — zero overlap!) */}
      <aside
        aria-label="Instruments de vitesse et de vent"
        className="w-[236px] bg-[#0b121e]/92 border border-white/12 rounded-xl p-3 text-slate-100 pointer-events-auto select-none"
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

          {/* Wind-Flow Dial (Blue arrows = True Wind flow, Live curved sail, Orange rim chevron = Apparent Wind) */}
          <WindVaneGauge
            trueWindRelDeg={twCompassRel}
            apparentWindRelDeg={awCompassRel}
            boomAngleDeg={telemetry.boomAngleDeg}
            theme="dark"
            size={74}
            title="Flux de vent (char pointé vers le haut) · Flèches bleues : sens du vent réel · Voile en direct · Repère orange : vent apparent"
          />
        </div>

        {/* True Wind (Blue) & Apparent Wind (Orange — matches 3D cue & WindVaneGauge!) */}
        <div className="mt-2.5 grid grid-cols-2 gap-1.5">
          <div className="rounded-lg bg-slate-900/90 border border-white/8 px-2.5 py-1.5">
            <div className="flex items-center gap-1 text-[10px] font-semibold text-sky-300">
              <span className="w-2 h-2 rounded-sm bg-sky-400 shrink-0" />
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
            <div className="flex items-center gap-1 text-[10px] font-semibold text-amber-300">
              <span className="w-2 h-2 rounded-sm bg-orange-400 shrink-0" />
              Vent apparent
            </div>
            <div className="font-mono-tabular text-sm font-bold text-white mt-0.5">
              {telemetry.apparentWindKts.toFixed(1)}{' '}
              <span className="text-[10px] font-normal text-slate-400">nds</span>
            </div>
          </div>
        </div>

        {/* Footer: Wind Side + Allure + Sand type */}
        <div className="mt-2 pt-2 border-t border-white/10 flex items-center justify-between gap-2 text-[11px]">
          <span className="truncate">
            <span className={`font-bold ${describeRelativeWind(twCompassRel).darkColor}`}>
              {describeRelativeWind(twCompassRel).label}
            </span>
            <span className="text-slate-500 mx-1" aria-hidden="true">·</span>
            <span className="text-slate-300 font-medium">{telemetry.pointOfSail}</span>
          </span>
          <button
            type="button"
            onClick={onOpenSpots}
            className="text-amber-300 hover:text-amber-200 font-semibold cursor-pointer shrink-0"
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

      {/* Proactive Terrain & Water Proximity Warning (positioned cleanly at top-[100px] below camera bar!) */}
      {!telemetry.capsized && telemetry.hazardAlert.severity !== 'none' && (
        <div
          role="status"
          className={`fixed top-[100px] left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2.5 shadow-lg pointer-events-auto ${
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
          {(telemetry.surface === 'mer' || telemetry.surface === 'sable_mou') && (
            <button
              type="button"
              onClick={onRightYacht}
              className="ml-1 px-2.5 py-1 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-[11px] cursor-pointer whitespace-nowrap"
            >
              Dégager (R)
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
