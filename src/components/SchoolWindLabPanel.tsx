import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Wind,
  X,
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
  isCompleted?: boolean;
  sessionCompleted?: boolean;
  resetKey?: number;
  onCompleteWindLab?: () => void;
  onRequestFinishLab?: () => void;
  compact: boolean;
  dockOpen?: boolean;
  onToggleDock?: () => void;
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

type LabTargetAllureId = 'travers' | 'pres' | 'largue' | 'bout_au_vent';

const ALLURE_PRESETS: ReadonlyArray<{
  id: LabTargetAllureId;
  label: string;
  hint: string;
  offsetDeg: number;
  color: string;
}> = [
  { id: 'travers', label: 'Travers', hint: '≈ 90° (allure école)', offsetDeg: 90, color: '#059669' },
  { id: 'pres', label: 'Près', hint: '≈ 50° (remonte au vent)', offsetDeg: 52, color: '#0284c7' },
  { id: 'largue', label: 'Largue', hint: '≈ 130° (vent 3/4 arrière)', offsetDeg: 132, color: '#d97706' },
  { id: 'bout_au_vent', label: 'Arrêt', hint: '< 38° (nez face au vent)', offsetDeg: 0, color: '#e11d48' },
];

const ALLURE_DWELL_MS = 1000;

/**
 * Interactive Monitor Briefing & Wind-Rose Lab:
 * - Guided 4-allure objective (Travers, Près, Largue, Zone d'arrêt) with ~1s dwell validation
 *   so students genuinely observe true vs apparent wind at each angle (by steering OR tapping presets).
 * - Triggers the standard workshop completion modal once 4/4 allures are observed, while keeping
 *   a quick "Clôturer" button available if the user chooses to keep exploring the Labo.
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
  isCompleted = false,
  sessionCompleted = false,
  resetKey = 0,
  onCompleteWindLab,
  onRequestFinishLab,
  compact,
  dockOpen,
  onToggleDock,
  onChangeWindKts,
  onChangeWindFromDeg,
  onChangeTimeScale,
  onChangeCamera,
  onToggleWindRose,
  onToggleSailVectors,
  onToggleWindField,
  onResetLab,
}) => {
  const [internalDockOpen, setInternalDockOpen] = useState(!compact);
  const [mobileDiagramExpanded, setMobileDiagramExpanded] = useState(false);
  const [validatedAllures, setValidatedAllures] = useState<Record<LabTargetAllureId, boolean>>({
    travers: false,
    pres: false,
    largue: false,
    bout_au_vent: false,
  });
  const [activeDwellPct, setActiveDwellPct] = useState<number>(0);
  const dwellRef = useRef<{ id: LabTargetAllureId | null; ms: number }>({ id: null, ms: 0 });
  const completionNotifiedRef = useRef(false);

  const isDockOpen = dockOpen !== undefined ? dockOpen : internalDockOpen;
  const handleToggleDock = () => {
    if (onToggleDock) {
      onToggleDock();
    } else {
      setInternalDockOpen((v) => !v);
    }
  };

  // Reset mission progress when the user explicitly restarts the Labo atelier
  useEffect(() => {
    setValidatedAllures({
      travers: false,
      pres: false,
      largue: false,
      bout_au_vent: false,
    });
    dwellRef.current = { id: null, ms: 0 };
    setActiveDwellPct(0);
    completionNotifiedRef.current = false;
  }, [resetKey]);

  const headingDeg = telemetry ? telemetry.headingDeg : 0;
  const trueWindFrom = telemetry ? telemetry.trueWindFromDeg : windFromDeg;
  // Signed true wind angle relative to bow (-180..+180)
  const rawTwa = (((trueWindFrom - headingDeg) % 360) + 540) % 360 - 180;
  const absTwa = Math.abs(rawTwa);
  const pointOfSail = classifyPointOfSail(absTwa);
  const currentTargetId: LabTargetAllureId | null =
    pointOfSail.id === 'travers' ||
    pointOfSail.id === 'pres' ||
    pointOfSail.id === 'largue' ||
    pointOfSail.id === 'bout_au_vent'
      ? pointOfSail.id
      : null;

  const validatedCount = ALLURE_PRESETS.filter((p) => validatedAllures[p.id]).length;
  const labTargetCount = ALLURE_PRESETS.length;
  const missionDone = validatedCount >= labTargetCount;
  const nextPendingPreset = ALLURE_PRESETS.find((p) => !validatedAllures[p.id]) ?? null;

  // Validate each target allure after ~1s of real-time observation (works while sailing, slow-mo, or paused)
  const currentTargetRef = useRef<LabTargetAllureId | null>(currentTargetId);
  currentTargetRef.current = currentTargetId;
  const validatedRef = useRef(validatedAllures);
  validatedRef.current = validatedAllures;

  useEffect(() => {
    const interval = window.setInterval(() => {
      const target = currentTargetRef.current;
      if (!target || validatedRef.current[target]) {
        if (dwellRef.current.ms !== 0) {
          dwellRef.current = { id: target, ms: 0 };
          setActiveDwellPct(0);
        }
        return;
      }
      if (dwellRef.current.id !== target) {
        dwellRef.current = { id: target, ms: 100 };
      } else {
        dwellRef.current.ms += 100;
      }
      const pct = Math.min(100, Math.round((dwellRef.current.ms / ALLURE_DWELL_MS) * 100));
      setActiveDwellPct(pct);
      if (dwellRef.current.ms >= ALLURE_DWELL_MS) {
        dwellRef.current = { id: target, ms: 0 };
        setActiveDwellPct(0);
        setValidatedAllures((prev) => (prev[target] ? prev : { ...prev, [target]: true }));
      }
    }, 100);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (missionDone && !completionNotifiedRef.current) {
      completionNotifiedRef.current = true;
      onCompleteWindLab?.();
    }
  }, [missionDone, onCompleteWindLab]);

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

  const flowShortLabel =
    sailFlow === 'optimal'
      ? 'Voile optimale'
      : sailFlow === 'faseye'
        ? 'Faseye · Borde'
        : 'Trop bordée · Choque';

  const flowColor =
    sailFlow === 'optimal'
      ? '#059669'
      : sailFlow === 'faseye'
        ? '#0284c7'
        : '#ea580c';

  const applyAllurePreset = (offsetDeg: number) => {
    const sign = rawTwa < 0 ? -1 : 1;
    const nextWindDeg = (((Math.round(headingDeg + sign * offsetDeg) % 360) + 360) % 360);
    onChangeWindFromDeg(nextWindDeg);
  };

  // Polar helper for SVG diagram centered at (96, 96) where 0° = top (bow of yacht)
  const polar = (degFromTop: number, r: number) => {
    const rad = ((degFromTop - 90) * Math.PI) / 180;
    return { x: 96 + Math.cos(rad) * r, y: 96 + Math.sin(rad) * r };
  };

  const twTip = polar(rawTwa, 72);
  const awTip = polar(appRelDeg, Math.min(78, 42 + (appKts / 30) * 36));
  const boomEnd = polar(180 + boomDeg, 46);

  const renderWindDiagramSvg = (sizeClass: string) => (
    <svg
      viewBox="0 0 192 192"
      className={sizeClass}
      role="img"
      aria-label="Schéma en temps réel du char, de la voile, du vent réel et du vent apparent"
    >
      {/* Compass outer circle */}
      <circle cx="96" cy="96" r="78" fill="#ffffff" stroke="#cbd5e1" strokeWidth="2" />
      {/* Ideal Travers ticks (±90°) */}
      <line x1="18" y1="96" x2="29" y2="96" stroke="#059669" strokeWidth="3" />
      <line x1="163" y1="96" x2="174" y2="96" stroke="#059669" strokeWidth="3" />
      {/* Bow reference line */}
      <line
        x1="96"
        y1="20"
        x2="96"
        y2="172"
        stroke="#e2e8f0"
        strokeWidth="1.5"
        strokeDasharray="3 3"
      />

      {/* Yacht hull silhouette (pointing UP = 0°) */}
      <path
        d="M 96 58 L 104 86 L 116 118 L 76 118 L 88 86 Z"
        fill="#0f172a"
        opacity="0.14"
        stroke="#334155"
        strokeWidth="2"
      />
      {/* Rear axle & wheels */}
      <line x1="72" y1="116" x2="120" y2="116" stroke="#334155" strokeWidth="3" />
      <rect x="68" y="109" width="5.5" height="14" rx="2" fill="#0f172a" />
      <rect x="118.5" y="109" width="5.5" height="14" rx="2" fill="#0f172a" />
      {/* Front wheel */}
      <rect x="93.5" y="54" width="5" height="12" rx="1.5" fill="#0f172a" />

      {/* Sail / Boom wing profile colored by flow state */}
      <line
        x1="96"
        y1="82"
        x2={boomEnd.x}
        y2={boomEnd.y}
        stroke={flowColor}
        strokeWidth="5.5"
        strokeLinecap="round"
      />
      <circle cx="96" cy="82" r="4.5" fill="#0f172a" />

      {/* True Wind Vector (Sky Blue — coming from outer rim toward center) */}
      <line
        x1={twTip.x}
        y1={twTip.y}
        x2="96"
        y2="96"
        stroke="#0284c7"
        strokeWidth="3"
        strokeDasharray="5 3"
      />
      <circle cx={twTip.x} cy={twTip.y} r="6" fill="#0284c7" stroke="#ffffff" strokeWidth="1.5" />

      {/* Apparent Wind Vector (Amber Gold — shifts forward as speed grows!) */}
      <line
        x1={awTip.x}
        y1={awTip.y}
        x2="96"
        y2="96"
        stroke="#d97706"
        strokeWidth="3.5"
      />
      <circle cx={awTip.x} cy={awTip.y} r="6.5" fill="#f59e0b" stroke="#ffffff" strokeWidth="1.5" />
    </svg>
  );

  const renderDockControlsContent = () => (
    <div className="space-y-3">
      {/* Row 0: 1-Tap Allure Tester — lets students & instructors instantly experience any point of sail */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
        <div className="flex items-center gap-2 text-[11px]">
          <span className="font-bold text-slate-600 whitespace-nowrap">
            Tester une allure :
          </span>
          <span
            className={`font-mono-tabular font-bold whitespace-nowrap ${
              missionDone || isCompleted ? 'text-emerald-700' : 'text-sky-700'
            }`}
          >
            {missionDone
              ? `Objectif atteint (${labTargetCount}/${labTargetCount}) ✓`
              : `Objectif : ${validatedCount}/${labTargetCount} allures`}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {ALLURE_PRESETS.map((preset) => {
            const active = pointOfSail.id === preset.id;
            const done = validatedAllures[preset.id];
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyAllurePreset(preset.offsetDeg)}
                className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap border inline-flex items-center gap-1 ${
                  active
                    ? 'bg-slate-900 border-slate-900 text-white shadow-sm'
                    : done
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-900 hover:bg-emerald-100'
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {done && <Check className="w-3 h-3 shrink-0" aria-hidden="true" />}
                {preset.label}
              </button>
            );
          })}
          {(missionDone || sessionCompleted || isCompleted) && onRequestFinishLab && (
            <button
              type="button"
              onClick={onRequestFinishLab}
              className="min-h-[34px] px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-sm"
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Clôturer
            </button>
          )}
        </div>
      </div>

      {/* Row 1: Playback Speed + Camera Views + 3D Overlays */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Time scale (Pause / 0.5x / 1x) */}
        <div className="flex items-center gap-1 bg-slate-200/80 p-1 rounded-xl">
          {(
            [
              { val: 0, label: 'Pause', icon: Pause },
              { val: 0.5, label: '0,5×', icon: Play },
              { val: 1, label: '1×', icon: Play },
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
        <div className="flex flex-wrap items-center gap-1.5">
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
            Vecteurs
          </button>
          <button
            type="button"
            onClick={onToggleWindField}
            className={`min-h-[34px] px-2.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              showWindField
                ? 'bg-slate-900 border-slate-900 text-white'
                : 'bg-white border-slate-300 text-slate-700'
            }`}
          >
            <Wind className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Flux
          </button>
          <button
            type="button"
            onClick={onResetLab}
            title="Replacer le char travers au vent"
            aria-label="Replacer le char travers au vent"
            className="min-h-[34px] min-w-[34px] px-2 rounded-xl bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 flex items-center justify-center gap-1 text-xs font-semibold cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            {compact && <span>Travers</span>}
          </button>
        </div>
      </div>

      {/* Row 2: Live Wind Strength & Direction Sliders with explicit units */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
        <label className="flex items-center gap-2.5 text-xs">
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
                className={`min-h-[30px] px-2 rounded text-[11px] font-mono-tabular font-bold cursor-pointer ${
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

        <label className="flex items-center gap-2.5 text-xs">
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
  );

  // =========================================================================
  // MOBILE / COMPACT WIND LAB:
  // Top live mini Wind-Rose & Point-of-Sail strip (tap to expand schematic)
  // + Thumb controls (Direction & Écoute) stay visible and usable!
  // + On-demand bottom Labo Settings sheet ("Réglages")
  // =========================================================================
  if (compact) {
    return (
      <>
        <section
          aria-label="Labo des allures en direct"
          className="fixed left-1/2 -translate-x-1/2 z-20 pointer-events-auto rounded-2xl bg-[#f8fafc]/96 border border-slate-900/14 text-slate-900 shadow-lg overflow-hidden"
          style={{
            top: 'max(3.85rem, calc(env(safe-area-inset-top) + 3.4rem))',
            width: 'min(440px, calc(100vw - 1rem))',
          }}
        >
          {/* Compact Top Readout Bar */}
          <div className="px-2.5 py-2 flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileDiagramExpanded((v) => !v)}
              aria-expanded={mobileDiagramExpanded}
              aria-label="Agrandi ou réduire le schéma du vent apparent"
              className="shrink-0 rounded-xl bg-white border border-slate-200 p-0.5 cursor-pointer hover:border-sky-400 transition-colors"
            >
              {renderWindDiagramSvg('w-[48px] h-[48px]')}
            </button>

            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex items-baseline gap-1.5">
                <span
                  className="font-display text-sm font-bold truncate"
                  style={{ color: pointOfSail.accentHex }}
                >
                  {pointOfSail.shortLabel}
                </span>
                <span className="font-mono-tabular text-xs font-bold text-slate-700 shrink-0">
                  {Math.round(absTwa)}°
                </span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span
                  className="text-[11px] font-semibold truncate"
                  style={{ color: flowColor }}
                >
                  {flowShortLabel}
                </span>
              </div>

              <div className="flex items-center gap-2 text-[11px] text-slate-600 font-mono-tabular">
                <span>
                  <strong className="text-sky-700 font-semibold">Réel</strong> {Math.round(windKts)}
                </span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span>
                  <strong className="text-amber-700 font-semibold">App.</strong> {Math.round(appKts)} nds
                </span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span className="font-bold text-slate-900">{Math.round(speedKmh)} km/h</span>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setMobileDiagramExpanded((v) => !v)}
                aria-label={mobileDiagramExpanded ? 'Réduire le schéma' : 'Voir le schéma'}
                className={`min-h-[40px] min-w-[36px] px-2 rounded-xl border text-xs font-bold flex items-center justify-center cursor-pointer ${
                  mobileDiagramExpanded
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-white border-slate-300 text-slate-700'
                }`}
              >
                {mobileDiagramExpanded ? (
                  <ChevronUp className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileDiagramExpanded(false);
                  handleToggleDock();
                }}
                aria-expanded={isDockOpen}
                className={`min-h-[40px] px-2.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  isDockOpen
                    ? 'bg-sky-700 border-sky-700 text-white'
                    : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-100'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Labo</span>
              </button>
            </div>
          </div>

          {/* Compact Live Mission Progress Strip (always visible on mobile so the goal is clear) */}
          <div className="px-2.5 py-1.5 border-t border-slate-200/90 bg-slate-50/90 flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[10.5px] font-bold">
                <span className={missionDone ? 'text-emerald-700' : 'text-sky-800'}>
                  {missionDone
                    ? 'Objectif Labo atteint (4/4) ✓'
                    : `Objectif ${validatedCount}/${labTargetCount}`}
                </span>
                {!missionDone && nextPendingPreset && (
                  <span className="text-slate-600 font-medium truncate">
                    · Essaie : {nextPendingPreset.label}
                  </span>
                )}
              </div>
              <div className="mt-1 grid grid-cols-4 gap-1">
                {ALLURE_PRESETS.map((preset) => {
                  const done = validatedAllures[preset.id];
                  const isTracking = !done && currentTargetId === preset.id && activeDwellPct > 0;
                  return (
                    <div
                      key={preset.id}
                      className="h-1.5 rounded-full bg-slate-200 overflow-hidden"
                      title={preset.label}
                    >
                      <div
                        className={`h-full rounded-full transition-[width] duration-100 ${
                          done ? 'bg-emerald-600' : 'bg-sky-600'
                        }`}
                        style={{ width: done ? '100%' : isTracking ? `${activeDwellPct}%` : '0%' }}
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            {(missionDone || sessionCompleted || isCompleted) && onRequestFinishLab && (
              <button
                type="button"
                onClick={onRequestFinishLab}
                className="shrink-0 min-h-[30px] px-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                Clôturer
              </button>
            )}
          </div>

          {/* Expandable Mobile Wind-Rose Schematic & Quick Allure Selector */}
          {mobileDiagramExpanded && (
            <div className="px-3 pb-3 pt-2 border-t border-slate-200 bg-white/95 space-y-2.5">
              <div className="flex items-center gap-3">
                <div className="shrink-0">{renderWindDiagramSvg('w-[116px] h-[116px]')}</div>
                <div className="min-w-0 flex-1 space-y-1.5 text-xs">
                  <div
                    className="font-display font-bold leading-snug"
                    style={{ color: pointOfSail.accentHex }}
                  >
                    {pointOfSail.label}
                  </div>
                  <p className="text-[11px] text-slate-600 leading-snug">{pointOfSail.advice}</p>
                  <div className="text-[11px] text-slate-600 space-y-0.5 pt-1 border-t border-slate-200">
                    <div>
                      <span className="font-semibold text-sky-700">Flèche bleue</span> : vent réel (
                      {Math.round(windFromDeg)}° {degToCardinal(windFromDeg)})
                    </div>
                    <div>
                      <span className="font-semibold text-amber-700">Flèche ambre</span> : vent
                      apparent · Écoute {sheetPct}%
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-1.5 pt-1">
                {ALLURE_PRESETS.map((preset) => {
                  const active = pointOfSail.id === preset.id;
                  const done = validatedAllures[preset.id];
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyAllurePreset(preset.offsetDeg)}
                      className={`min-h-[38px] rounded-xl text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-1 ${
                        active
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : done
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                            : 'bg-slate-50 border-slate-300 text-slate-700'
                      }`}
                    >
                      {done && <Check className="w-3 h-3 shrink-0" aria-hidden="true" />}
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* On-Demand Mobile Bottom Sheet (Direction & Écoute hide cleanly while this is open) */}
        {isDockOpen && (
          <div
            className="fixed left-1/2 -translate-x-1/2 z-30 pointer-events-auto rounded-2xl bg-[#f8fafc] border border-slate-900/15 text-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[60dvh]"
            style={{
              bottom: 'max(0.5rem, env(safe-area-inset-bottom))',
              width: 'min(520px, calc(100vw - 1rem))',
            }}
          >
            <div className="shrink-0 px-3.5 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="font-display text-xs font-bold text-slate-950">
                Réglages du Labo des allures
              </div>
              <button
                type="button"
                onClick={handleToggleDock}
                className="min-h-[36px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <span>Piloter</span>
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
            <div className="overflow-y-auto px-3.5 py-3">{renderDockControlsContent()}</div>
          </div>
        )}
      </>
    );
  }

  // =========================================================================
  // DESKTOP / LARGE TABLET WIND LAB:
  // Top-Left Scientific Wind-Rose Card + Collapsible Bottom Monitor Dock
  // =========================================================================
  return (
    <>
      <aside
        aria-label="Diagramme des allures et vent apparent"
        className="fixed left-3.5 z-20 w-[264px] rounded-2xl bg-[#f8fafc]/96 border border-slate-900/12 text-slate-900 shadow-lg pointer-events-auto overflow-hidden"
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
          {/* Guided 4-Allure Mission Checklist (always visible on Desktop even when bottom dock is hidden) */}
          <div className="w-full pb-2.5 mb-2 border-b border-slate-200 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-bold text-slate-800">Objectif Labo</span>
              <span
                className={`font-mono-tabular font-bold ${
                  missionDone ? 'text-emerald-700' : 'text-sky-700'
                }`}
              >
                {missionDone ? '4/4 validé ✓' : `${validatedCount}/${labTargetCount} allures`}
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1">
              {ALLURE_PRESETS.map((preset) => {
                const active = pointOfSail.id === preset.id;
                const done = validatedAllures[preset.id];
                const isTracking = !done && currentTargetId === preset.id && activeDwellPct > 0;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyAllurePreset(preset.offsetDeg)}
                    title={`${preset.label} : ${preset.hint}`}
                    className={`relative overflow-hidden min-h-[28px] px-1 rounded-lg border text-[10.5px] font-bold transition-colors cursor-pointer inline-flex items-center justify-center gap-0.5 ${
                      done
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                        : active
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {isTracking && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-0 left-0 bg-sky-500/35 pointer-events-none transition-[width] duration-100"
                        style={{ width: `${activeDwellPct}%` }}
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center gap-0.5">
                      {done && <Check className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />}
                      {preset.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {!missionDone && nextPendingPreset ? (
              <p className="text-[10.5px] text-slate-600 leading-snug">
                Observe <strong className="text-slate-900">{nextPendingPreset.label}</strong> (
                {nextPendingPreset.hint}) en pilotant ou en cliquant.
              </p>
            ) : (
              onRequestFinishLab && (
                <button
                  type="button"
                  onClick={onRequestFinishLab}
                  className="w-full min-h-[32px] px-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Clôturer l’atelier
                </button>
              )
            )}
          </div>

          {renderWindDiagramSvg('w-[144px] h-[144px]')}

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
          <p className="w-full mt-1.5 text-[11px] text-slate-600 leading-snug">
            {pointOfSail.advice}
          </p>
        </div>
      </aside>

      {/* Collapsible Bottom Monitor Briefing Dock */}
      <div
        className="fixed left-1/2 -translate-x-1/2 z-20 flex flex-col items-center pointer-events-none"
        style={{
          bottom: 'max(0.85rem, env(safe-area-inset-bottom))',
          width: 'min(840px, calc(100vw - 1.25rem))',
        }}
      >
        <button
          type="button"
          onClick={handleToggleDock}
          className="pointer-events-auto mb-1.5 min-h-[34px] px-3.5 rounded-t-xl rounded-b-md bg-[#f8fafc]/96 border border-slate-900/15 text-slate-800 text-xs font-semibold flex items-center gap-1.5 shadow-sm hover:bg-white cursor-pointer whitespace-nowrap"
        >
          {isDockOpen ? (
            <>
              <ChevronDown className="w-3.5 h-3.5 text-sky-700" aria-hidden="true" />
              Masquer le pupitre (Plein écran 3D)
            </>
          ) : (
            <>
              <ChevronUp className="w-3.5 h-3.5 text-sky-700" aria-hidden="true" />
              Afficher le pupitre Labo
            </>
          )}
        </button>

        {isDockOpen && (
          <div className="pointer-events-auto w-full rounded-2xl bg-[#f8fafc]/96 border border-slate-900/14 text-slate-900 shadow-xl px-4 py-3">
            {renderDockControlsContent()}
          </div>
        )}
      </div>
    </>
  );
};
