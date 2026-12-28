import React, { useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  Pause,
  Play,
  RotateCcw,
  Wind,
} from 'lucide-react';
import { classifyPointOfSail } from '../sim/schoolCurriculum';
import type { CameraMode, SimTelemetry } from '../sim/types';

interface SchoolWindLabPanelProps {
  telemetry: SimTelemetry | null;
  windKts: number;
  windFromDeg: number;
  timeScale: number;
  cameraMode: CameraMode;
  showWindRose: boolean;
  showSailVectors: boolean;
  showWindField: boolean;
  compact: boolean;
  onChangeWindKts: (kts: number) => void;
  onChangeWindFromDeg: (deg: number) => void;
  onChangeTimeScale: (scale: number) => void;
  onChangeCamera: (cam: CameraMode) => void;
  onToggleWindRose: () => void;
  onToggleSailVectors: () => void;
  onToggleWindField: () => void;
  onResetLab: () => void;
}

const COMPASS_POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];

function degToCardinal(deg: number): string {
  const norm = ((deg % 360) + 360) % 360;
  return COMPASS_POINTS[Math.round(norm / 45) % 8] ?? 'O';
}

/**
 * Interactive Monitor Briefing & Wind-Rose Lab:
 * - Live top-down SVG Wind-Rose + Sail Cross-Section + True vs Apparent Wind vectors
 * - Collapsible bottom Briefing Dock (Pause / 0.5x / 1x, wind speed & angle, 3D overlays, cameras)
 * Keeps the central 3D Plage de Lestrevet unobstructed for classroom / tablet briefings.
 */
export const SchoolWindLabPanel: React.FC<SchoolWindLabPanelProps> = ({
  telemetry,
  windKts,
  windFromDeg,
  timeScale,
  cameraMode,
  showWindRose,
  showSailVectors,
  showWindField,
  compact,
  onChangeWindKts,
  onChangeWindFromDeg,
  onChangeTimeScale,
  onChangeCamera,
  onToggleWindRose,
  onToggleSailVectors,
  onToggleWindField,
  onResetLab,
}) => {
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const headingDeg = telemetry ? telemetry.headingDeg : 0;
  const trueWindFrom = telemetry ? telemetry.trueWindFromDeg : windFromDeg;
  // Signed true wind angle relative to bow (-180..+180)
  const rawTwa = (((trueWindFrom - headingDeg) % 360) + 540) % 360 - 180;
  const absTwa = Math.abs(rawTwa);
  const pointOfSail = classifyPointOfSail(absTwa);

  const appRelDeg = telemetry ? telemetry.apparentWindRelDeg : rawTwa;
  const appKts = telemetry ? telemetry.apparentWindKts : windKts;
  const speedKmh = telemetry ? telemetry.speedKmh : 0;
  const boomDeg = telemetry ? telemetry.boomAngleDeg : 28;
  const sailFlow = telemetry?.sailFlow ?? 'optimal';
  const sheetPct = telemetry ? Math.round(telemetry.effectiveSheetTrim * 100) : 35;

  const flowLabel =
    sailFlow === 'optimal'
      ? 'Écoulement optimal'
      : sailFlow === 'faseye'
        ? 'Voile faseye · Border'
        : 'Trop bordée · Choquer';

  const flowColor =
    sailFlow === 'optimal'
      ? '#059669'
      : sailFlow === 'faseye'
        ? '#0284c7'
        : '#ea580c';

  // Polar helper for SVG diagram centered at (96, 96) where 0° = top (bow of yacht)
  const polar = (degFromTop: number, r: number) => {
    const rad = ((degFromTop - 90) * Math.PI) / 180;
    return { x: 96 + Math.cos(rad) * r, y: 96 + Math.sin(rad) * r };
  };

  const twTip = polar(rawTwa, 72);
  const awTip = polar(appRelDeg, Math.min(78, 42 + (appKts / 30) * 36));
  const boomEnd = polar(180 + boomDeg, 46);

  return (
    <>
      {/* Live Scientific Wind-Rose & Sail Cutout Card (Top-Left, unobtrusive on desktop/tablet) */}
      {!compact && (
        <aside
          aria-label="Diagramme des allures et vent apparent"
          className="fixed left-3.5 z-20 w-[264px] rounded-2xl bg-[#f8fafc]/95 border border-slate-900/12 text-slate-900 shadow-lg pointer-events-auto overflow-hidden"
          style={{ top: 'max(4.5rem, calc(env(safe-area-inset-top) + 4rem))' }}
        >
          <div className="px-3.5 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-slate-500">Allure actuelle</div>
              <div
                className="font-display text-sm font-bold leading-tight truncate"
                style={{ color: pointOfSail.accentHex }}
              >
                {pointOfSail.label}
              </div>
            </div>
            <span className="font-mono-tabular text-xs font-bold text-slate-700 shrink-0">
              {Math.round(absTwa)}°
            </span>
          </div>

          <div className="px-3 py-2.5 flex flex-col items-center">
            <svg
              viewBox="0 0 192 192"
              className="w-[172px] h-[172px]"
              role="img"
              aria-label="Schéma en temps réel du char, de la voile, du vent réel et du vent apparent"
            >
              {/* Compass outer circle */}
              <circle cx="96" cy="96" r="78" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1.5" />
              {/* Ideal Travers ticks (±90°) */}
              <line x1="18" y1="96" x2="28" y2="96" stroke="#059669" strokeWidth="2.5" />
              <line x1="164" y1="96" x2="174" y2="96" stroke="#059669" strokeWidth="2.5" />
              {/* Bow reference line */}
              <line
                x1="96"
                y1="20"
                x2="96"
                y2="172"
                stroke="#e2e8f0"
                strokeWidth="1"
                strokeDasharray="3 3"
              />

              {/* Yacht hull silhouette (pointing UP = 0°) */}
              <path
                d="M 96 58 L 104 86 L 116 118 L 76 118 L 88 86 Z"
                fill="#0f172a"
                opacity="0.12"
                stroke="#334155"
                strokeWidth="1.5"
              />
              {/* Rear axle & wheels */}
              <line x1="72" y1="116" x2="120" y2="116" stroke="#334155" strokeWidth="2.5" />
              <rect x="68" y="109" width="5" height="14" rx="2" fill="#0f172a" />
              <rect x="119" y="109" width="5" height="14" rx="2" fill="#0f172a" />
              {/* Front wheel */}
              <rect x="94" y="54" width="4" height="12" rx="1.5" fill="#0f172a" />

              {/* Sail / Boom wing profile colored by flow state */}
              <line
                x1="96"
                y1="82"
                x2={boomEnd.x}
                y2={boomEnd.y}
                stroke={flowColor}
                strokeWidth="4.5"
                strokeLinecap="round"
              />
              <circle cx="96" cy="82" r="4" fill="#0f172a" />

              {/* True Wind Vector (Sky Blue — coming from outer rim toward center) */}
              <line
                x1={twTip.x}
                y1={twTip.y}
                x2="96"
                y2="96"
                stroke="#0284c7"
                strokeWidth="2.5"
                strokeDasharray="4 3"
              />
              <circle cx={twTip.x} cy={twTip.y} r="5" fill="#0284c7" stroke="#ffffff" strokeWidth="1.5" />

              {/* Apparent Wind Vector (Amber Gold — shifts forward as speed grows!) */}
              <line
                x1={awTip.x}
                y1={awTip.y}
                x2="96"
                y2="96"
                stroke="#d97706"
                strokeWidth="3"
              />
              <circle cx={awTip.x} cy={awTip.y} r="5.5" fill="#f59e0b" stroke="#ffffff" strokeWidth="1.5" />
            </svg>

            {/* Clean tabular readout — Zero pill boxes */}
            <div className="w-full grid grid-cols-2 gap-x-3 gap-y-1.5 pt-2 border-t border-slate-200 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-sky-700 font-semibold">Vent réel</span>
                <span className="font-mono-tabular font-bold text-slate-900">
                  {Math.round(windKts)} nds
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-amber-700 font-semibold">Apparent</span>
                <span className="font-mono-tabular font-bold text-slate-900">
                  {Math.round(appKts)} nds
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium">Vitesse</span>
                <span className="font-mono-tabular font-bold text-slate-900">
                  {Math.round(speedKmh)} km/h
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium">Écoute</span>
                <span className="font-mono-tabular font-bold text-slate-900">{sheetPct}%</span>
              </div>
            </div>

            <div
              className="w-full mt-2 pt-2 border-t border-slate-200 text-[11px] font-semibold flex items-center justify-between"
              style={{ color: flowColor }}
            >
              <span>{flowLabel}</span>
              <span className="text-slate-500 font-normal">
                {degToCardinal(windFromDeg)} · {Math.round(windFromDeg)}°
              </span>
            </div>
          </div>
        </aside>
      )}

      {/* Collapsible Bottom Monitor Briefing Dock (Three.js Zero Viewport Occlusion pattern) */}
      <div
        className="fixed left-1/2 -translate-x-1/2 z-20 flex flex-col items-center pointer-events-none"
        style={{
          bottom: compact
            ? 'max(0.45rem, env(safe-area-inset-bottom))'
            : 'max(0.85rem, env(safe-area-inset-bottom))',
          width: 'min(820px, calc(100vw - 1.25rem))',
        }}
      >
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="pointer-events-auto mb-1.5 min-h-[32px] px-3.5 rounded-t-xl rounded-b-md bg-[#f8fafc]/95 border border-slate-900/15 text-slate-800 text-xs font-semibold flex items-center gap-1.5 shadow-sm hover:bg-white cursor-pointer whitespace-nowrap"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5 text-sky-700" aria-hidden="true" />
              Afficher le pupitre moniteur
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5 text-sky-700" aria-hidden="true" />
              Masquer le pupitre (Plein écran 3D)
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-auto w-full rounded-2xl bg-[#f8fafc]/96 border border-slate-900/14 text-slate-900 shadow-xl px-4 py-3 space-y-3">
            {/* Row 1: Playback Speed + Camera Views + 3D Overlays */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              {/* Time scale (Pause / 0.5x / 1x) */}
              <div className="flex items-center gap-1 bg-slate-200/80 p-1 rounded-xl">
                {(
                  [
                    { val: 0, label: 'Pause', icon: Pause },
                    { val: 0.5, label: 'Ralenti 0,5×', icon: Play },
                    { val: 1, label: 'Normal 1×', icon: Play },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  const active = Math.abs(timeScale - opt.val) < 0.05;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => onChangeTimeScale(opt.val)}
                      className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-slate-900 text-white shadow-sm'
                          : 'text-slate-700 hover:text-slate-950'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {/* Camera Presets */}
              <div className="flex items-center gap-1 bg-slate-200/80 p-1 rounded-xl">
                <Camera className="w-3.5 h-3.5 text-slate-500 ml-1.5 mr-0.5 shrink-0" aria-hidden="true" />
                {(
                  [
                    { id: 'haute', label: 'Suivi' },
                    { id: 'dessus', label: 'Dessus' },
                    { id: 'atelier', label: '360°' },
                    { id: 'pilote', label: 'Pilote' },
                  ] as Array<{ id: CameraMode; label: string }>
                ).map((cam) => (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => onChangeCamera(cam.id)}
                    className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      cameraMode === cam.id
                        ? 'bg-sky-700 text-white shadow-sm'
                        : 'text-slate-700 hover:text-slate-950'
                    }`}
                  >
                    {cam.label}
                  </button>
                ))}
              </div>

              {/* 3D Pedagogical Layers + Reset */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onToggleWindRose}
                  className={`min-h-[34px] px-2.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    showWindRose
                      ? 'bg-emerald-700 border-emerald-700 text-white'
                      : 'bg-white border-slate-300 text-slate-700'
                  }`}
                >
                  <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Rose 3D
                </button>
                <button
                  type="button"
                  onClick={onToggleSailVectors}
                  className={`min-h-[34px] px-2.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    showSailVectors
                      ? 'bg-sky-700 border-sky-700 text-white'
                      : 'bg-white border-slate-300 text-slate-700'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Flèches voile
                </button>
                <button
                  type="button"
                  onClick={onToggleWindField}
                  className={`hidden sm:flex min-h-[34px] px-2.5 rounded-xl border text-xs font-bold items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    showWindField
                      ? 'bg-slate-900 border-slate-900 text-white'
                      : 'bg-white border-slate-300 text-slate-700'
                  }`}
                >
                  <Wind className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Flux plage
                </button>
                <button
                  type="button"
                  onClick={onResetLab}
                  title="Replacer le char travers au vent"
                  aria-label="Replacer le char travers au vent"
                  className="min-h-[34px] min-w-[34px] rounded-xl bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Row 2: Live Wind Strength & Direction Sliders with explicit units */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
              <label className="flex items-center gap-3 text-xs">
                <span className="font-semibold text-slate-600 whitespace-nowrap w-24">
                  Vent :{' '}
                  <strong className="font-mono-tabular text-slate-950">
                    {Math.round(windKts)} nds
                  </strong>
                </span>
                <input
                  type="range"
                  min={6}
                  max={28}
                  step={1}
                  value={Math.round(windKts)}
                  onChange={(e) => onChangeWindKts(Number(e.target.value))}
                  className="sim-slider flex-1 accent-sky-700"
                />
                <span className="flex items-center gap-1 shrink-0">
                  {[12, 16, 22].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => onChangeWindKts(preset)}
                      className={`px-1.5 py-1 rounded text-[11px] font-mono-tabular font-bold cursor-pointer ${
                        Math.round(windKts) === preset
                          ? 'bg-sky-700 text-white'
                          : 'bg-slate-200/80 text-slate-700 hover:bg-slate-300'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </span>
              </label>

              <label className="flex items-center gap-3 text-xs">
                <span className="font-semibold text-slate-600 whitespace-nowrap w-28">
                  Direction :{' '}
                  <strong className="font-mono-tabular text-slate-950">
                    {Math.round(windFromDeg)}° {degToCardinal(windFromDeg)}
                  </strong>
                </span>
                <input
                  type="range"
                  min={0}
                  max={355}
                  step={5}
                  value={Math.round(((windFromDeg % 360) + 360) % 360)}
                  onChange={(e) => onChangeWindFromDeg(Number(e.target.value))}
                  className="sim-slider flex-1 accent-sky-700"
                />
              </label>
            </div>
          </div>
        )}
      </div>
    </>
  );
};
