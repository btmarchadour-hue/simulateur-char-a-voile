import React from 'react';
import {
  CloudRain,
  Compass,
  MapPin,
  RefreshCw,
  Sun,
  Waves,
  Wind,
  X,
} from 'lucide-react';
import {
  FRENCH_SPOTS,
  recommendSailSizeForWind,
  SAND_TYPE_LIST,
} from '../sim/catalog';
import { getWindSpeedHex } from '../sim/physics';
import { formatCompassCardinal } from '../sim/realWind';
import type { SandType, SpotId, SpotLiveWeather } from '../sim/types';

interface SpotsModalProps {
  activeSpotId: SpotId;
  weatherMap: Record<SpotId, SpotLiveWeather>;
  loadingWeather: boolean;
  sandType: SandType;
  autoSandBySpot: boolean;
  usingTestBreeze: boolean;
  onSelectSpot: (spotId: SpotId) => void;
  onRefreshWeather: () => void;
  onSelectSand: (sand: SandType) => void;
  onToggleAutoSand: () => void;
  onToggleTestBreeze: () => void;
  onClose: () => void;
}

export const SpotsModal: React.FC<SpotsModalProps> = ({
  activeSpotId,
  weatherMap,
  loadingWeather,
  sandType,
  autoSandBySpot,
  usingTestBreeze,
  onSelectSpot,
  onRefreshWeather,
  onSelectSand,
  onToggleAutoSand,
  onToggleTestBreeze,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-30 bg-slate-950/65 flex items-center justify-center p-4 pointer-events-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Choix du spot, vent réel et type de sable"
        className="w-full max-w-[680px] max-h-[86vh] overflow-y-auto bg-[#0b121e] border border-white/15 rounded-2xl p-5 text-slate-100"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-white/10">
          <div>
            <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <MapPin className="w-5 h-5 text-sky-400 shrink-0" aria-hidden="true" />
              Spots & Météo en direct
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Choisissez une plage où le vent souffle en ce moment, et réglez la qualité du sable.
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onRefreshWeather}
              disabled={loadingWeather}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 border border-white/10 flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loadingWeather ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Actualiser
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* 6 French Spots Grid */}
        <div className="mt-4">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Plages françaises (vent réel Open-Meteo)
            </span>
            <button
              type="button"
              onClick={onToggleTestBreeze}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                usingTestBreeze
                  ? 'bg-amber-400 text-slate-950 border-amber-300'
                  : 'bg-slate-900 text-slate-300 border-white/10 hover:text-white'
              }`}
            >
              {usingTestBreeze ? 'Brise test 14 kts active' : 'Forcer une brise 14 kts'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {FRENCH_SPOTS.map((spot) => {
              const w = weatherMap[spot.id];
              const isSelected = spot.id === activeSpotId;
              const recSail = recommendSailSizeForWind(w.windKts);
              const windHex = getWindSpeedHex(w.windKts);

              return (
                <button
                  key={spot.id}
                  type="button"
                  onClick={() => onSelectSpot(spot.id)}
                  className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-sky-500/15 border-sky-400'
                      : 'bg-slate-900/90 border-white/10 hover:border-white/25 hover:bg-slate-800/80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white truncate">
                        {spot.name}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {spot.region} ({spot.department})
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div
                        className="font-mono-tabular text-base font-bold leading-none"
                        style={{ color: windHex }}
                      >
                        {w.windKts.toFixed(0)} <span className="text-[11px]">kts</span>
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5 flex items-center justify-end gap-1">
                        <Compass className="w-3 h-3" aria-hidden="true" />
                        {formatCompassCardinal(w.windFromDeg)} · raf. {Math.round(w.gustsKts)}
                      </div>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-400 mt-1.5 line-clamp-1">
                    {spot.beachNote}
                  </p>

                  <div className="mt-2 pt-2 border-t border-white/8 flex items-center justify-between text-[11px]">
                    <span className="text-slate-300 flex items-center gap-1">
                      {w.atmosphere === 'squall_rain' ? (
                        <CloudRain className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
                      ) : (
                        <Sun className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                      )}
                      {w.isLive ? `Direct ${w.updatedAtLabel}` : 'Météo estimée'}
                    </span>
                    <span className="text-emerald-300 font-semibold">
                      Voile conseillée : {recSail === '6.0' ? '6' : recSail} m²
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Sand Quality Selector (Jumelé à la réalité ou choix manuel) */}
        <div className="mt-5 pt-4 border-t border-white/10">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-1.5">
              <Waves className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
                Type de sable
              </span>
            </div>
            <button
              type="button"
              onClick={onToggleAutoSand}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                autoSandBySpot
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                  : 'bg-slate-900 text-slate-400 border-white/10 hover:text-white'
              }`}
            >
              {autoSandBySpot ? 'Jumelé au spot & météo (Auto)' : 'Choix manuel'}
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {SAND_TYPE_LIST.map((sand) => {
              const active = sandType === sand.id;
              return (
                <button
                  key={sand.id}
                  type="button"
                  onClick={() => onSelectSand(sand.id)}
                  className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-amber-400/18 border-amber-300 text-white'
                      : 'bg-slate-900/90 border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  <div className="text-xs font-bold">{sand.shortLabel}</div>
                  <div className="text-[10px] text-amber-300/90 font-medium mt-0.5">
                    {sand.speedNote}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-1 leading-snug">
                    {sand.description}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer Confirm */}
        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Wind className="w-4 h-4" aria-hidden="true" />
            Rouler sur ce spot
          </button>
        </div>
      </div>
    </div>
  );
};
