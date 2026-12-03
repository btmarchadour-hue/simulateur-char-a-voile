import React from 'react';
import {
  Check,
  Compass,
  Flag,
  MapPin,
  Monitor,
  Play,
  RefreshCw,
  Smartphone,
  Sparkles,
  Waves,
  Wind,
} from 'lucide-react';
import type { AppUiMode, MobileControlMode } from '../sim/mobileMotion';
import {
  FRENCH_SPOTS,
  HULL_COLOR_PALETTE,
  recommendSailSizeForWind,
  SAIL_COLOR_THEMES,
  SAIL_SIZE_LIST,
  SAND_TYPE_LIST,
} from '../sim/catalog';
import { getWindSpeedHex } from '../sim/physics';
import { formatCompassCardinal } from '../sim/realWind';
import type {
  SailSizeId,
  SandType,
  SpotId,
  SpotLiveWeather,
  YachtCustomization,
} from '../sim/types';
import { ClubLogo } from './ClubLogo';

export type QuickCourseMode = 'free' | 'banane' | 'triangle';

interface WelcomeOverlayProps {
  uiMode: AppUiMode;
  mobileControlMode: MobileControlMode;
  mobileAssistSheet: boolean;
  activeSpotId: SpotId;
  weatherMap: Record<SpotId, SpotLiveWeather>;
  loadingWeather: boolean;
  customization: YachtCustomization;
  sandType: SandType;
  autoSandBySpot: boolean;
  courseMode: QuickCourseMode;
  onChangeUiMode: (mode: AppUiMode) => void;
  onChangeMobileControlMode: (mode: MobileControlMode) => void;
  onToggleMobileAssistSheet: () => void;
  onSelectSpot: (spotId: SpotId) => void;
  onRefreshWeather: () => void;
  onChangeSailSize: (id: SailSizeId) => void;
  onChangeHullColor: (hex: string) => void;
  onChangeSailTheme: (themeId: string, primaryHex: string, accentHex: string) => void;
  onChangeSailNumber: (num: string) => void;
  onSelectSand: (sand: SandType) => void;
  onToggleAutoSand: () => void;
  onSelectCourseMode: (mode: QuickCourseMode) => void;
  onStartSailing: () => void;
}

const COURSE_OPTIONS: Array<{ id: QuickCourseMode; label: string; hint: string }> = [
  { id: 'free', label: 'Libre', hint: 'Plage ouverte' },
  { id: 'banane', label: 'Banane', hint: 'Tour chrono' },
  { id: 'triangle', label: 'Triangle', hint: '3 bouées chrono' },
];

export const WelcomeOverlay: React.FC<WelcomeOverlayProps> = ({
  uiMode,
  mobileControlMode,
  mobileAssistSheet,
  activeSpotId,
  weatherMap,
  loadingWeather,
  customization,
  sandType,
  autoSandBySpot,
  courseMode,
  onChangeUiMode,
  onChangeMobileControlMode,
  onToggleMobileAssistSheet,
  onSelectSpot,
  onRefreshWeather,
  onChangeSailSize,
  onChangeHullColor,
  onChangeSailTheme,
  onChangeSailNumber,
  onSelectSand,
  onToggleAutoSand,
  onSelectCourseMode,
  onStartSailing,
}) => {
  const activeWeather = weatherMap[activeSpotId];
  const recommendedSail = recommendSailSizeForWind(activeWeather?.windKts ?? 14);

  return (
    <div className="fixed inset-0 z-30 pointer-events-none flex items-stretch p-3 sm:p-5">
      {/* Left Docked Virtual-Regatta Launch & Configuration Panel (Live 3D CVBM Yacht orbits cleanly on the right) */}
      <section
        aria-label="Accueil et préparation de sortie"
        className="w-full max-w-[464px] h-full flex flex-col bg-[#0b121e]/94 border border-white/14 rounded-2xl text-slate-100 shadow-2xl pointer-events-auto overflow-hidden"
      >
        {/* Official Brand Banner — Char à Voile du Bout du Monde */}
        <div className="shrink-0 bg-white border-b border-amber-400/40">
          <ClubLogo variant="banner" />
        </div>

        {/* Version PC / Version Mobile Switcher */}
        <div className="shrink-0 px-4 pt-3 pb-2.5 border-b border-white/10 bg-slate-950/60">
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-900 border border-white/10">
            <button
              type="button"
              onClick={() => onChangeUiMode('pc')}
              className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                uiMode === 'pc'
                  ? 'bg-sky-400 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Monitor className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Version PC
            </button>
            <button
              type="button"
              onClick={() => onChangeUiMode('mobile')}
              className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                uiMode === 'mobile'
                  ? 'bg-sky-400 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Version Mobile
            </button>
          </div>
        </div>

        {/* Scrollable Setup Sections */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* 1. Spot Selection */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <h2 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-hidden="true" />
                1. Choisir le spot
              </h2>
              <button
                type="button"
                onClick={onRefreshWeather}
                disabled={loadingWeather}
                className="text-[11px] text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3 h-3 ${loadingWeather ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                Météo live
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {FRENCH_SPOTS.map((spot) => {
                const w = weatherMap[spot.id];
                const selected = spot.id === activeSpotId;
                const windHex = getWindSpeedHex(w.windKts);
                return (
                  <button
                    key={spot.id}
                    type="button"
                    onClick={() => onSelectSpot(spot.id)}
                    className={`text-left px-2.5 py-2 rounded-xl border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-sky-500/18 border-sky-400 text-white'
                        : 'bg-slate-900/80 border-white/8 text-slate-300 hover:border-white/25 hover:bg-slate-800/80'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <span className="text-xs font-bold leading-tight truncate">
                        {spot.name}
                      </span>
                      <span
                        className="font-mono-tabular text-xs font-bold shrink-0"
                        style={{ color: windHex }}
                      >
                        {Math.round(w.windKts)} kts
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-400 mt-0.5">
                      <span className="truncate">
                        {spot.department} · {spot.region.split('·')[0].trim()}
                      </span>
                      <span className="flex items-center gap-0.5 shrink-0">
                        <Compass className="w-2.5 h-2.5" aria-hidden="true" />
                        {formatCompassCardinal(w.windFromDeg)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {uiMode === 'mobile' ? (
            /* Streamlined Smartphone Setup — Zero Jargon, Gyroscope Ready */
            <div className="pt-3 border-t border-white/8 space-y-4">
              <div>
                <h2 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5 mb-2">
                  <Smartphone className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-hidden="true" />
                  2. Pilotage avec le téléphone
                </h2>
                <div className="space-y-2">
                  {(
                    [
                      {
                        id: 'gyro_full',
                        title: 'Gyroscope complet (Interactif)',
                        desc: 'Tournez le téléphone pour diriger · Levez / penchez pour border la voile.',
                      },
                      {
                        id: 'gyro_steer',
                        title: 'Gyroscope + Pouce droit',
                        desc: 'Tournez le téléphone pour diriger · Glissez le pouce droit pour la voile.',
                      },
                      {
                        id: 'touch',
                        title: 'Tactile simple (2 pouces)',
                        desc: 'Pouce gauche pour tourner · Pouce droit pour border ou choquer.',
                      },
                    ] as Array<{ id: MobileControlMode; title: string; desc: string }>
                  ).map((opt) => {
                    const active = mobileControlMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeMobileControlMode(opt.id)}
                        className={`w-full text-left px-3.5 py-2.5 rounded-xl border transition-colors cursor-pointer ${
                          active
                            ? 'bg-sky-500/18 border-sky-400 text-white'
                            : 'bg-slate-900/80 border-white/10 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <div className="text-xs font-bold">{opt.title}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                          {opt.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={onToggleMobileAssistSheet}
                className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  mobileAssistSheet
                    ? 'bg-emerald-500/18 border-emerald-400/50 text-emerald-100'
                    : 'bg-slate-900/80 border-white/10 text-slate-300'
                }`}
              >
                <span className="flex items-center gap-2 text-xs font-semibold">
                  <Sparkles className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
                  Voile assistée (idéal 1re sortie)
                </span>
                <span className="text-xs font-bold">
                  {mobileAssistSheet ? 'Activée' : 'Désactivée'}
                </span>
              </button>
            </div>
          ) : (
            <>
              {/* 2. Sail Size (4 tailles : 2.5 / 3.5 / 4.5 / 6 m²) */}
              <div className="pt-3 border-t border-white/8">
            <div className="flex items-center justify-between gap-2 mb-2">
              <h2 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <Wind className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                2. Surface de voile
              </h2>
              <span className="text-[11px] text-slate-400">
                Vent du spot :{' '}
                <strong className="text-white font-mono-tabular">
                  {Math.round(activeWeather?.windKts ?? 14)} kts
                </strong>
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {SAIL_SIZE_LIST.map((sail) => {
                const active = customization.sailSizeId === sail.id;
                const ideal = recommendedSail === sail.id;
                return (
                  <button
                    key={sail.id}
                    type="button"
                    onClick={() => onChangeSailSize(sail.id)}
                    className={`py-2 px-1.5 rounded-xl border text-center transition-colors cursor-pointer ${
                      active
                        ? 'bg-sky-400 text-slate-950 border-sky-300'
                        : 'bg-slate-900/80 border-white/10 text-slate-200 hover:border-white/25'
                    }`}
                  >
                    <div className="font-display text-sm font-bold leading-none">
                      {sail.shortLabel} m²
                    </div>
                    <div
                      className={`text-[9px] font-semibold mt-1 ${
                        active
                          ? 'text-slate-900'
                          : ideal
                            ? 'text-emerald-300'
                            : 'text-slate-400'
                      }`}
                    >
                      {ideal ? 'Conseillée' : `${sail.recommendedWindMinKts}+ kts`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Sand & Course */}
          <div className="pt-3 border-t border-white/8 grid grid-cols-1 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                  <Waves className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                  3. Sable de la plage
                </span>
                <button
                  type="button"
                  onClick={onToggleAutoSand}
                  className={`text-[10px] font-semibold transition-colors cursor-pointer ${
                    autoSandBySpot ? 'text-emerald-300' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {autoSandBySpot ? 'Auto selon spot' : 'Manuel'}
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {SAND_TYPE_LIST.map((sand) => {
                  const active = sandType === sand.id;
                  return (
                    <button
                      key={sand.id}
                      type="button"
                      onClick={() => onSelectSand(sand.id)}
                      className={`py-1.5 px-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-amber-400/20 border-amber-300 text-white'
                          : 'bg-slate-900/80 border-white/8 text-slate-300 hover:border-white/20'
                      }`}
                    >
                      {sand.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5 mb-1.5">
                <Flag className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-hidden="true" />
                Parcours
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {COURSE_OPTIONS.map((opt) => {
                  const active = courseMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSelectCourseMode(opt.id)}
                      className={`py-1.5 px-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-500/20 border-emerald-400 text-white'
                          : 'bg-slate-900/80 border-white/8 text-slate-300 hover:border-white/20'
                      }`}
                    >
                      <div className="text-xs font-bold leading-tight">{opt.label}</div>
                      <div className="text-[10px] text-slate-400">{opt.hint}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 4. Personnaliser son Char Ludic CVBM (Siège coque, Garde-boue, Voile) */}
          <div className="pt-3 border-t border-white/8 space-y-3">
            <h2 className="text-xs font-semibold text-slate-200">
              4. Personnaliser mon Ludic (Seagull)
            </h2>

            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold text-slate-400 mb-1.5">
                  Siège &amp; garde-boue
                </div>
                <div className="flex items-center gap-1.5">
                  {HULL_COLOR_PALETTE.map((swatch) => {
                    const selected =
                      customization.hullColor.toLowerCase() === swatch.hex.toLowerCase();
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        onClick={() => onChangeHullColor(swatch.hex)}
                        title={swatch.label}
                        aria-label={`Coque ${swatch.label}`}
                        className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-transform cursor-pointer ${
                          selected ? 'border-sky-300 scale-110' : 'border-white/25 hover:scale-105'
                        }`}
                        style={{ backgroundColor: swatch.hex }}
                      >
                        {selected && (
                          <Check
                            className={`w-3 h-3 ${
                              swatch.hex === '#f8fafc' || swatch.hex === '#eab308'
                                ? 'text-slate-950'
                                : 'text-white'
                            }`}
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="w-[108px] shrink-0">
                <label
                  htmlFor="welcome-sail-num"
                  className="block text-[11px] font-semibold text-slate-400 mb-1"
                >
                  N° voile
                </label>
                <input
                  id="welcome-sail-num"
                  type="text"
                  maxLength={9}
                  value={customization.sailNumber}
                  onChange={(e) => onChangeSailNumber(e.target.value.toUpperCase())}
                  placeholder="CVBM 29"
                  className="w-full px-2.5 py-1 rounded-lg bg-slate-900 border border-white/15 focus:border-sky-400 focus:outline-none font-display text-xs font-bold tracking-wider text-white uppercase"
                />
              </div>
            </div>

            <div>
              <div className="text-[11px] font-semibold text-slate-400 mb-1.5">
                Couleurs de voile
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {SAIL_COLOR_THEMES.map((theme) => {
                  const selected = customization.sailThemeId === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() =>
                        onChangeSailTheme(theme.id, theme.primaryHex, theme.accentHex)
                      }
                      className={`px-2 py-1.5 rounded-lg border flex items-center gap-1.5 transition-colors cursor-pointer ${
                        selected
                          ? 'bg-sky-400/18 border-sky-400 text-white'
                          : 'bg-slate-900/80 border-white/8 text-slate-300 hover:border-white/20'
                      }`}
                    >
                      <span className="flex w-4 h-4 rounded overflow-hidden border border-white/20 shrink-0">
                        <span
                          className="w-1/2 h-full"
                          style={{ backgroundColor: theme.primaryHex }}
                        />
                        <span
                          className="w-1/2 h-full"
                          style={{ backgroundColor: theme.accentHex }}
                        />
                      </span>
                      <span className="text-[10px] font-semibold truncate">{theme.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
            </>
          )}
        </div>

        {/* Sticky Primary Action */}
        <div className="px-5 py-3.5 border-t border-white/10 bg-[#080e18]/94 shrink-0">
          <button
            type="button"
            onClick={onStartSailing}
            className="w-full min-h-[48px] py-3 px-4 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-display font-bold text-sm tracking-wide flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4 fill-slate-950" aria-hidden="true" />
            {uiMode === 'mobile' ? 'Jouer en Version Mobile' : 'Prendre le départ (Version PC)'}
          </button>
        </div>
      </section>
    </div>
  );
};
