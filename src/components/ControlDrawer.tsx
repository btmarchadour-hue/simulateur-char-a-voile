import React, { useMemo } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Compass,
  Flag,
  Footprints,
  MapPin,
  Shield,
  SlidersHorizontal,
  Trophy,
  Wind,
  Zap,
} from 'lucide-react';
import {
  CHASSIS_SPECS,
  COURSE_PRESETS,
  EVAL_CRITERIA,
  SCHOOL_SAIL_LIST,
  SEAT_COLOR_PALETTE,
  TERRAIN_LIST,
  WEATHER_LIST,
  YACHT_CLASS_LIST,
  YACHT_SPECS,
} from '../sim/catalog';
import { computeSpeedPolar, getRealismLabel } from '../sim/physics';
import type {
  AppMode,
  AutoReleaseConfig,
  ChassisId,
  EvalCriterionId,
  EvalGrade,
  InstructorSession,
  PlacementTool,
  RaceRecord,
  RigTuning,
  SchoolSailId,
  SessionObjective,
  SimTelemetry,
  StartProcedure,
  TerrainId,
  ValidationIssue,
  WeatherScenarioId,
  WindConfig,
  YachtClassId,
} from '../sim/types';
import { PolarChart } from './PolarChart';

interface ControlDrawerProps {
  open: boolean;
  onToggleOpen: () => void;
  mode: AppMode;
  telemetry: SimTelemetry;
  yachtId: YachtClassId;
  onSelectYacht: (id: YachtClassId) => void;
  onSelectSchoolSail: (id: SchoolSailId) => void;
  tuning: RigTuning;
  onChangeTuning: (patch: Partial<RigTuning>) => void;
  terrainId: TerrainId;
  onSelectTerrain: (id: TerrainId) => void;
  wind: WindConfig;
  onChangeWind: (patch: Partial<WindConfig>) => void;
  onSelectWeather: (id: WeatherScenarioId) => void;
  realismLevel: number;
  onChangeRealism: (val: number) => void;
  showTuto: boolean;
  onToggleTuto: () => void;
  autoReleaseConfig: AutoReleaseConfig;
  onChangeAutoRelease: (patch: Partial<AutoReleaseConfig>) => void;
  onRearmAutoRelease: () => void;
  onTriggerGust: () => void;

  // Course & Director
  selectedCourseId: string;
  onSelectCourse: (id: string) => void;
  startProcedure: StartProcedure;
  onChangeStartProcedure: (proc: StartProcedure) => void;
  onStartRace: (examMode: boolean) => void;
  onStopRace: () => void;
  ghostEnabled: boolean;
  onToggleGhost: () => void;
  records: RaceRecord[];
  directorActive: boolean;
  onToggleDirector: () => void;
  customRaceMarksCount: number;
  onClearDirectorMarks: () => void;

  // Moniteur FFCV
  session: InstructorSession;
  onChangeSession: (patch: Partial<InstructorSession>) => void;
  onChangeEvalGrade: (id: EvalCriterionId, grade: EvalGrade) => void;
  placementTool: PlacementTool;
  onChangePlacementTool: (tool: PlacementTool) => void;
  onAlignStopZoneToWind: () => void;
  onClearCustomMarks: () => void;
  validationIssues: ValidationIssue[];
  pedestrianActive: boolean;
  onTogglePedestrian: () => void;
  onInjectWeatherHazard: () => void;
  onTestInstructorCourse: () => void;
}

const MODE_TITLES: Record<AppMode, string> = {
  pilotage: 'Réglages Pilotage',
  nelly: 'Boîtier NELLY',
  course: 'Course & Directeur',
  moniteur: 'Moniteur FFCV',
  atelier: 'Atelier R&D',
};

const OBJECTIVES: Array<{ id: SessionObjective; label: string }> = [
  { id: 'demarrage_arret', label: 'Démarrage & Arrêt sécurité' },
  { id: 'virements', label: 'Virements de bord' },
  { id: 'empannages', label: 'Empannages contrôlés' },
  { id: 'vitesse_reglage', label: 'Vitesse & réglage écoute' },
  { id: 'louvoyage', label: 'Louvoyage près serré' },
];

const EVAL_GRADES: Array<{ id: EvalGrade; label: string; activeCls: string }> = [
  { id: 'ACQUIS', label: 'Acquis', activeCls: 'bg-emerald-400 text-slate-950' },
  { id: 'A_AJUSTER', label: 'Ajuster', activeCls: 'bg-amber-400 text-slate-950' },
  { id: 'NON_ACQUIS', label: 'Non', activeCls: 'bg-rose-500 text-white' },
];

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = (sec - m * 60).toFixed(1).padStart(4, '0');
  return `${m}:${s}`;
}

export const ControlDrawer: React.FC<ControlDrawerProps> = (props) => {
  const { open, onToggleOpen, mode, telemetry, yachtId, tuning, wind } = props;

  const spec = YACHT_SPECS[yachtId];
  const polarPoints = useMemo(
    () =>
      mode === 'atelier'
        ? computeSpeedPolar(yachtId, tuning, wind.speedKts, props.terrainId)
        : [],
    [mode, yachtId, tuning, wind.speedKts, props.terrainId],
  );

  const courseRecords = useMemo(
    () => props.records.filter((r) => r.courseId === props.selectedCourseId).slice(0, 4),
    [props.records, props.selectedCourseId],
  );

  if (!open) {
    return (
      <button
        type="button"
        onClick={onToggleOpen}
        title="Ouvrir le panneau de réglages [H]"
        className="fixed top-1/2 -translate-y-1/2 right-0 z-20 py-4 px-2 bg-[#0b121e]/92 hover:bg-slate-800 border-y border-l border-white/15 rounded-l-xl text-slate-200 flex flex-col items-center gap-2 cursor-pointer shadow-lg"
      >
        <SlidersHorizontal className="w-4 h-4 text-sky-400" aria-hidden="true" />
        <span
          className="text-[10px] font-semibold tracking-wider uppercase text-slate-300"
          style={{ writingMode: 'vertical-rl' }}
        >
          {MODE_TITLES[mode]}
        </span>
      </button>
    );
  }

  return (
    <aside
      aria-label={MODE_TITLES[mode]}
      className="fixed top-14 right-0 bottom-0 z-20 w-[312px] bg-[#0b121e]/94 border-l border-white/12 text-slate-100 flex flex-col pointer-events-auto"
    >
      {/* Drawer Header */}
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-sky-400" aria-hidden="true" />
          <h2 className="font-display text-sm font-bold text-white">{MODE_TITLES[mode]}</h2>
        </div>
        <button
          type="button"
          onClick={onToggleOpen}
          title="Replier le panneau [H]"
          className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
        >
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Scrollable Contextual Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs">
        {/* ==================== 1. PILOTAGE ==================== */}
        {mode === 'pilotage' && (
          <>
            {/* 3 Voiles CVBM École équilibrées (5,5 / 4,2 / 2,4 m²) */}
            <section className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-300">
                  Voiles CVBM École (équilibrées)
                </span>
                <span className="text-[10px] text-slate-400">
                  {yachtId === 'cvbm_ecole' ? `${tuning.sailAreaM2.toFixed(1)} m²` : spec.shortName}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {SCHOOL_SAIL_LIST.map((s) => {
                  const active = yachtId === 'cvbm_ecole' && tuning.schoolSailId === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => props.onSelectSchoolSail(s.id)}
                      className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-sky-400/18 border-sky-400 text-white'
                          : 'bg-slate-900/90 border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: s.accentHex }}
                        />
                        <span className="font-mono-tabular font-bold text-[11px]">
                          {s.areaM2.toFixed(1)} m²
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5 truncate">{s.windHint}</div>
                    </button>
                  );
                })}
              </div>

              {/* Quick class switch + Pilot Sail Number */}
              <div className="grid grid-cols-2 gap-1.5 pt-1">
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">Classe de char</label>
                  <select
                    value={yachtId}
                    onChange={(e) => props.onSelectYacht(e.target.value as YachtClassId)}
                    className="w-full px-2 py-1.5 rounded-lg bg-slate-900 border border-white/12 text-xs text-white"
                  >
                    {YACHT_CLASS_LIST.map((y) => (
                      <option key={y.id} value={y.id}>
                        {y.shortName} ({y.sailAreaM2}m²)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">N° de voile</label>
                  <input
                    type="text"
                    maxLength={9}
                    value={tuning.pilotSailNumber}
                    onChange={(e) =>
                      props.onChangeTuning({ pilotSailNumber: e.target.value })
                    }
                    className="w-full px-2 py-1.5 rounded-lg bg-slate-900 border border-white/12 text-xs font-mono-tabular font-semibold text-white uppercase"
                    placeholder="FRA 44"
                  />
                </div>
              </div>
            </section>

            {/* 4 Spots / Terrains */}
            <section className="space-y-1.5 pt-2 border-t border-white/10">
              <div className="text-[11px] font-semibold text-slate-300">Terrain &amp; Spot</div>
              <div className="grid grid-cols-2 gap-1.5">
                {TERRAIN_LIST.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => props.onSelectTerrain(t.id)}
                    className={`px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                      props.terrainId === t.id
                        ? 'bg-sky-400 text-slate-950 border-sky-400 font-semibold'
                        : 'bg-slate-900/90 text-slate-300 border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="text-[11px] leading-tight">{t.label}</div>
                    <div
                      className={`text-[9px] mt-0.5 truncate ${
                        props.terrainId === t.id ? 'text-slate-800' : 'text-slate-500'
                      }`}
                    >
                      {t.subtitle}
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* 5 Scénarios Météo + Force & Direction */}
            <section className="space-y-2 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-300">Météo &amp; Vent</span>
                <button
                  type="button"
                  onClick={props.onTriggerGust}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-400/20 hover:bg-amber-400/35 text-amber-300 border border-amber-400/35 text-[10px] font-semibold cursor-pointer"
                >
                  <Zap className="w-3 h-3" aria-hidden="true" />
                  Risée +13 kts
                </button>
              </div>
              <div className="flex flex-wrap gap-1">
                {WEATHER_LIST.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => props.onSelectWeather(w.id)}
                    className={`px-2 py-1 text-[10px] font-medium rounded-md border cursor-pointer ${
                      wind.scenarioId === w.id
                        ? 'bg-sky-400 text-slate-950 border-sky-400 font-semibold'
                        : 'bg-slate-900 text-slate-300 border-white/10 hover:text-white'
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>

              <div className="space-y-2 pt-1">
                <label className="block">
                  <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                    <span>Force du vent</span>
                    <span className="font-mono-tabular font-semibold text-sky-300">
                      {wind.speedKts} kts
                    </span>
                  </div>
                  <input
                    type="range"
                    min={6}
                    max={30}
                    step={1}
                    value={wind.speedKts}
                    onChange={(e) => props.onChangeWind({ speedKts: Number(e.target.value) })}
                    className="w-full accent-sky-400"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                    <span>Direction vent</span>
                    <span className="font-mono-tabular font-semibold text-sky-300">
                      {wind.fromDeg}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={355}
                    step={5}
                    value={wind.fromDeg}
                    onChange={(e) => props.onChangeWind({ fromDeg: Number(e.target.value) })}
                    className="w-full accent-sky-400"
                  />
                </label>
              </div>
            </section>

            {/* Réalisme + Défi Tuto */}
            <section className="space-y-2 pt-2 border-t border-white/10">
              <label className="block">
                <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                  <span>Niveau de réalisme</span>
                  <span className="font-semibold text-sky-300">
                    {getRealismLabel(props.realismLevel)} ({Math.round(props.realismLevel * 100)}%)
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={props.realismLevel}
                  onChange={(e) => props.onChangeRealism(Number(e.target.value))}
                  className="w-full accent-sky-400"
                />
              </label>

              <button
                type="button"
                onClick={props.onToggleTuto}
                className={`w-full py-1.5 px-3 rounded-lg border text-[11px] font-medium cursor-pointer ${
                  props.showTuto
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                    : 'bg-slate-900 text-slate-300 border-white/10'
                }`}
              >
                {props.showTuto ? 'Défi Tuto 4 étapes : Activé' : 'Activer le Défi Tuto 4 étapes'}
              </button>
            </section>
          </>
        )}

        {/* ==================== 2. NELLY ==================== */}
        {mode === 'nelly' && (
          <>
            <div className="p-3 rounded-lg bg-slate-900/90 border border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-semibold text-white">
                  <Shield className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                  Auto-largueur NELLY
                </div>
                <button
                  type="button"
                  onClick={() =>
                    props.onChangeAutoRelease({ enabled: !props.autoReleaseConfig.enabled })
                  }
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                    props.autoReleaseConfig.enabled
                      ? 'bg-emerald-400 text-slate-950'
                      : 'bg-slate-700 text-slate-300'
                  }`}
                >
                  {props.autoReleaseConfig.enabled ? 'ACTIVÉ' : 'COUPÉ'}
                </button>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Largue automatiquement l&apos;écoute dès que la gîte dépasse le seuil critique
                pendant 400 ms pour empêcher le chavirage en rafale.
              </p>
            </div>

            <div className="space-y-3">
              <label className="block">
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-slate-300">Seuil Alerte (bip + LED ambre)</span>
                  <span className="font-mono-tabular font-bold text-amber-300">
                    {props.autoReleaseConfig.alertDeg}°
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={28}
                  value={props.autoReleaseConfig.alertDeg}
                  onChange={(e) =>
                    props.onChangeAutoRelease({
                      alertDeg: Math.min(
                        Number(e.target.value),
                        props.autoReleaseConfig.limitDeg - 2,
                      ),
                    })
                  }
                  className="w-full accent-amber-400"
                />
              </label>

              <label className="block">
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-slate-300">Seuil Largage (servo 90°)</span>
                  <span className="font-mono-tabular font-bold text-rose-400">
                    {props.autoReleaseConfig.limitDeg}°
                  </span>
                </div>
                <input
                  type="range"
                  min={16}
                  max={36}
                  value={props.autoReleaseConfig.limitDeg}
                  onChange={(e) =>
                    props.onChangeAutoRelease({
                      limitDeg: Math.max(
                        Number(e.target.value),
                        props.autoReleaseConfig.alertDeg + 2,
                      ),
                    })
                  }
                  className="w-full accent-rose-400"
                />
              </label>

              <label className="flex items-center justify-between p-2.5 rounded-lg bg-slate-900 border border-white/10 cursor-pointer">
                <div>
                  <div className="font-medium text-slate-200">Mode Débutant figé</div>
                  <div className="text-[10px] text-slate-400">
                    Simule un élève qui oublie de choquer l&apos;écoute
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={props.autoReleaseConfig.beginnerFreeze}
                  onChange={(e) =>
                    props.onChangeAutoRelease({ beginnerFreeze: e.target.checked })
                  }
                  className="w-4 h-4 accent-sky-400"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={props.onTriggerGust}
                className="py-2 px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                Test Rafale
              </button>
              <button
                type="button"
                onClick={props.onRearmAutoRelease}
                className="py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-white border border-white/15 font-semibold cursor-pointer"
              >
                Réarmer
              </button>
            </div>

            <div className="p-2.5 rounded-lg bg-slate-900/80 border border-white/10 space-y-1.5 text-[11px]">
              <div className="flex justify-between">
                <span className="text-slate-400">Angle bras servo</span>
                <span className="font-mono-tabular font-semibold text-white">
                  {Math.round(telemetry.autoRelease.servoAngleDeg)}°
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Chrono danger (&gt;400ms)</span>
                <span className="font-mono-tabular font-semibold text-amber-300">
                  {Math.round(telemetry.autoRelease.dangerElapsedMs)} ms
                </span>
              </div>
            </div>
          </>
        )}

        {/* ==================== 3. COURSE ==================== */}
        {mode === 'course' && (
          <>
            <section className="space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-300">Parcours Officiels</div>
              <div className="space-y-1.5">
                {COURSE_PRESETS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => props.onSelectCourse(c.id)}
                    className={`w-full p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      props.selectedCourseId === c.id && !props.directorActive
                        ? 'bg-sky-400/18 border-sky-400 text-white'
                        : 'bg-slate-900 border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-xs">{c.name}</span>
                      <span className="text-[10px] text-slate-400">{c.laps} tours</span>
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">{c.description}</div>
                  </button>
                ))}
              </div>
            </section>

            {/* Procédure de départ & Options */}
            <section className="space-y-2 pt-2 border-t border-white/10">
              <div className="text-[11px] font-semibold text-slate-300">Procédure de départ</div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => props.onChangeStartProcedure('quick')}
                  className={`py-1.5 px-2 rounded-lg border text-[11px] font-medium cursor-pointer ${
                    props.startProcedure === 'quick'
                      ? 'bg-sky-400 text-slate-950 border-sky-400 font-semibold'
                      : 'bg-slate-900 text-slate-300 border-white/10'
                  }`}
                >
                  Rapide (3 s)
                </button>
                <button
                  type="button"
                  onClick={() => props.onChangeStartProcedure('training_10_15')}
                  className={`py-1.5 px-2 rounded-lg border text-[11px] font-medium cursor-pointer ${
                    props.startProcedure === 'training_10_15'
                      ? 'bg-sky-400 text-slate-950 border-sky-400 font-semibold'
                      : 'bg-slate-900 text-slate-300 border-white/10'
                  }`}
                >
                  Lancé 12 s (OCS)
                </button>
              </div>

              <label className="flex items-center justify-between p-2 rounded-lg bg-slate-900 border border-white/10 cursor-pointer">
                <span className="text-[11px] text-slate-200">Fantôme meilleur tour (Ghost)</span>
                <input
                  type="checkbox"
                  checked={props.ghostEnabled}
                  onChange={props.onToggleGhost}
                  className="w-4 h-4 accent-sky-400"
                />
              </label>

              <div className="grid grid-cols-2 gap-1.5">
                {telemetry.race.phase === 'idle' || telemetry.race.phase === 'finished' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => props.onStartRace(false)}
                      className="py-2 px-3 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-semibold cursor-pointer flex items-center justify-center gap-1"
                    >
                      <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                      Départ Libre
                    </button>
                    <button
                      type="button"
                      onClick={() => props.onStartRace(true)}
                      className="py-2 px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold cursor-pointer"
                    >
                      Mode Examen
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={props.onStopRace}
                    className="col-span-2 py-2 px-3 rounded-lg bg-rose-500 hover:bg-rose-400 text-white font-semibold cursor-pointer"
                  >
                    Abandonner la manche
                  </button>
                )}
              </div>
            </section>

            {/* Directeur de Course */}
            <section className="space-y-2 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-300">
                  Directeur de Course
                </span>
                <button
                  type="button"
                  onClick={props.onToggleDirector}
                  className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                    props.directorActive
                      ? 'bg-sky-400 text-slate-950'
                      : 'bg-slate-800 text-slate-300 hover:text-white'
                  }`}
                >
                  {props.directorActive ? 'Actif' : 'Créer parcours'}
                </button>
              </div>
              {props.directorActive && (
                <div className="p-2.5 rounded-lg bg-slate-900 border border-sky-400/35 space-y-2">
                  <p className="text-[10px] text-sky-200">
                    Cliquez sur la plage en vue dessus pour poser la ligne et les bouées ({props.customRaceMarksCount} posées).
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => props.onChangePlacementTool('director_start')}
                      className={`py-1.5 rounded text-[11px] font-medium cursor-pointer ${
                        props.placementTool === 'director_start'
                          ? 'bg-sky-400 text-slate-950 font-semibold'
                          : 'bg-slate-800 text-slate-200'
                      }`}
                    >
                      Poser Départ
                    </button>
                    <button
                      type="button"
                      onClick={() => props.onChangePlacementTool('director_bouee')}
                      className={`py-1.5 rounded text-[11px] font-medium cursor-pointer ${
                        props.placementTool === 'director_bouee'
                          ? 'bg-amber-400 text-slate-950 font-semibold'
                          : 'bg-slate-800 text-slate-200'
                      }`}
                    >
                      Poser Bouée
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={props.onClearDirectorMarks}
                    className="w-full py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-300 cursor-pointer"
                  >
                    Effacer les marques perso
                  </button>
                </div>
              )}
            </section>

            {/* Records */}
            <section className="space-y-1.5 pt-2 border-t border-white/10">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
                <Trophy className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                Meilleurs Chronos
              </div>
              {courseRecords.length === 0 ? (
                <div className="text-[11px] text-slate-500">Aucun temps enregistré sur ce parcours.</div>
              ) : (
                <div className="space-y-1">
                  {courseRecords.map((r, i) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between px-2.5 py-1.5 rounded bg-slate-900 border border-white/10 text-[11px]"
                    >
                      <span className="text-slate-300">
                        #{i + 1} · {YACHT_SPECS[r.yachtId].shortName}
                      </span>
                      <span className="font-mono-tabular font-bold text-emerald-400">
                        {formatTime(r.timeSec)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {/* ==================== 4. MONITEUR FFCV ==================== */}
        {mode === 'moniteur' && (
          <>
            <section className="space-y-2">
              <div className="grid grid-cols-2 gap-1.5">
                {(['CQP', 'BPJEPS'] as const).map((dip) => (
                  <button
                    key={dip}
                    type="button"
                    onClick={() => props.onChangeSession({ diploma: dip })}
                    className={`py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                      props.session.diploma === dip
                        ? 'bg-sky-400 text-slate-950 border-sky-400'
                        : 'bg-slate-900 text-slate-300 border-white/10'
                    }`}
                  >
                    {dip}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[10px] text-slate-400">Niveau FFCV</span>
                  <select
                    value={props.session.ffcvLevel}
                    onChange={(e) =>
                      props.onChangeSession({
                        ffcvLevel: Number(e.target.value) as 1 | 2 | 3 | 4,
                      })
                    }
                    className="mt-1 w-full px-2 py-1.5 rounded-lg bg-slate-900 border border-white/12 text-xs text-white"
                  >
                    <option value={1}>Niveau 1</option>
                    <option value={2}>Niveau 2</option>
                    <option value={3}>Niveau 3</option>
                    <option value={4}>Niveau 4</option>
                  </select>
                </label>

                <label className="block">
                  <span className="text-[10px] text-slate-400">
                    Élèves ({props.session.studentCount})
                  </span>
                  <input
                    type="range"
                    min={2}
                    max={12}
                    value={props.session.studentCount}
                    onChange={(e) =>
                      props.onChangeSession({ studentCount: Number(e.target.value) })
                    }
                    className="mt-2.5 w-full accent-sky-400"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-[10px] text-slate-400">Objectif pédagogique</span>
                <select
                  value={props.session.objective}
                  onChange={(e) =>
                    props.onChangeSession({ objective: e.target.value as SessionObjective })
                  }
                  className="mt-1 w-full px-2 py-1.5 rounded-lg bg-slate-900 border border-white/12 text-xs text-white"
                >
                  {OBJECTIVES.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
            </section>

            {/* Terrain & Mode Piéton */}
            <section className="space-y-1.5 pt-2 border-t border-white/10">
              <div className="text-[11px] font-semibold text-slate-300">
                Dispositif Plage &amp; Piéton
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    props.onChangePlacementTool(
                      props.placementTool === 'stop_zone' ? 'none' : 'stop_zone',
                    )
                  }
                  className={`py-1.5 px-2 rounded-lg border text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer ${
                    props.placementTool === 'stop_zone'
                      ? 'bg-emerald-400 text-slate-950 border-emerald-400 font-semibold'
                      : 'bg-slate-900 text-slate-200 border-white/10'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                  Zone d&apos;arrêt
                </button>
                <button
                  type="button"
                  onClick={() =>
                    props.onChangePlacementTool(props.placementTool === 'plot' ? 'none' : 'plot')
                  }
                  className={`py-1.5 px-2 rounded-lg border text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer ${
                    props.placementTool === 'plot'
                      ? 'bg-amber-400 text-slate-950 border-amber-400 font-semibold'
                      : 'bg-slate-900 text-slate-200 border-white/10'
                  }`}
                >
                  <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                  Poser Plots
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={props.onAlignStopZoneToWind}
                  className="py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Compass className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                  Aligner vent
                </button>
                <button
                  type="button"
                  onClick={props.onClearCustomMarks}
                  className="py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-white/10 text-[11px] cursor-pointer"
                >
                  Effacer plots
                </button>
              </div>

              <button
                type="button"
                onClick={props.onTogglePedestrian}
                className={`w-full py-2 px-3 rounded-lg border font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                  props.pedestrianActive
                    ? 'bg-violet-400 text-slate-950 border-violet-300'
                    : 'bg-slate-900 hover:bg-slate-800 text-violet-300 border-violet-400/35'
                }`}
              >
                <Footprints className="w-4 h-4" aria-hidden="true" />
                {props.pedestrianActive
                  ? 'Quitter Mode Piéton'
                  : 'Mode Piéton (Char élève auto)'}
              </button>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={props.onInjectWeatherHazard}
                  className="py-1.5 px-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/35 text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Wind className="w-3.5 h-3.5" aria-hidden="true" />
                  Aléa Grain
                </button>
                <button
                  type="button"
                  onClick={props.onTestInstructorCourse}
                  className="py-1.5 px-2 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 text-[11px] font-semibold cursor-pointer"
                >
                  Tester le tracé
                </button>
              </div>
            </section>

            {/* Validation sécurité auto */}
            <section className="space-y-1.5 pt-2 border-t border-white/10">
              <div className="text-[11px] font-semibold text-slate-300">Audit Sécurité Auto</div>
              {props.validationIssues.map((iss, i) => (
                <div
                  key={i}
                  className={`p-2 rounded-lg border text-[11px] flex items-start gap-2 ${
                    iss.severity === 'error'
                      ? 'bg-rose-500/15 border-rose-500/35 text-rose-200'
                      : iss.severity === 'warning'
                        ? 'bg-amber-500/15 border-amber-400/35 text-amber-200'
                        : 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                  }`}
                >
                  {iss.severity === 'ok' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                  <span>{iss.message}</span>
                </div>
              ))}
            </section>

            {/* Grille d'évaluation officielle 5 critères */}
            <section className="space-y-2 pt-2 border-t border-white/10">
              <div className="text-[11px] font-semibold text-slate-300">
                Grille Jurys {props.session.diploma} (5 critères)
              </div>
              {EVAL_CRITERIA.map((crit) => {
                const current = props.session.evaluation[crit.id];
                return (
                  <div
                    key={crit.id}
                    className="p-2 rounded-lg bg-slate-900 border border-white/10 space-y-1.5"
                  >
                    <div className="text-[11px] font-medium text-slate-200">{crit.label}</div>
                    <div className="grid grid-cols-3 gap-1">
                      {EVAL_GRADES.map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => props.onChangeEvalGrade(crit.id, g.id)}
                          className={`py-1 rounded text-[10px] font-semibold cursor-pointer ${
                            current === g.id
                              ? g.activeCls
                              : 'bg-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          {g.label}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </section>
          </>
        )}

        {/* ==================== 5. ATELIER R&D ==================== */}
        {mode === 'atelier' && (
          <>
            {/* 4 Classes CVBM + Châssis 20PEM / 10PEM */}
            <section className="space-y-2">
              <div className="text-[11px] font-semibold text-slate-300">
                Plateforme CVBM &amp; Châssis (Chasse 47,5°)
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {YACHT_CLASS_LIST.map((y) => (
                  <button
                    key={y.id}
                    type="button"
                    onClick={() => props.onSelectYacht(y.id)}
                    className={`p-2 rounded-lg border text-left cursor-pointer ${
                      yachtId === y.id
                        ? 'bg-sky-400/18 border-sky-400 text-white'
                        : 'bg-slate-900 border-white/10 text-slate-300'
                    }`}
                  >
                    <div className="font-semibold text-[11px]">{y.shortName}</div>
                    <div className="text-[10px] text-slate-400">
                      {y.sailAreaM2} m² · {y.massKg} kg
                    </div>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {(['20PEM', '10PEM'] as ChassisId[]).map((cid) => {
                  const cs = CHASSIS_SPECS[cid];
                  return (
                    <button
                      key={cid}
                      type="button"
                      onClick={() => props.onChangeTuning({ chassis: cid })}
                      className={`p-2 rounded-lg border text-left cursor-pointer ${
                        tuning.chassis === cid
                          ? 'bg-sky-400 text-slate-950 border-sky-400 font-semibold'
                          : 'bg-slate-900 text-slate-300 border-white/10'
                      }`}
                    >
                      <div className="text-[11px] font-bold">{cs.label}</div>
                      <div
                        className={`text-[9px] mt-0.5 ${
                          tuning.chassis === cid ? 'text-slate-800' : 'text-slate-500'
                        }`}
                      >
                        Flèche {cs.axleSweepDeg}° · Garde +{Math.round(cs.clearanceBonusM * 100)}cm
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Réglages Gréement & Live Trim */}
            <section className="space-y-2.5 pt-2 border-t border-white/10">
              <div className="text-[11px] font-semibold text-slate-300">
                Gréement, Voile &amp; Train Roulant
              </div>

              <label className="block">
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-slate-300">Surface voile</span>
                  <span className="font-mono-tabular text-sky-300 font-semibold">
                    {tuning.sailAreaM2.toFixed(1)} m²
                  </span>
                </div>
                <input
                  type="range"
                  min={spec.minSailAreaM2}
                  max={spec.maxSailAreaM2}
                  step={0.1}
                  value={tuning.sailAreaM2}
                  onChange={(e) => props.onChangeTuning({ sailAreaM2: Number(e.target.value) })}
                  className="w-full accent-sky-400"
                />
              </label>

              <label className="block">
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-slate-300">Bordure (Creuse → Plate)</span>
                  <span className="font-mono-tabular text-sky-300">
                    {Math.round(tuning.outHaulTension * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={tuning.outHaulTension}
                  onChange={(e) =>
                    props.onChangeTuning({ outHaulTension: Number(e.target.value) })
                  }
                  className="w-full accent-sky-400"
                />
              </label>

              <label className="block">
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-slate-300">Tire-bôme (Avant → Arrière)</span>
                  <span className="font-mono-tabular text-sky-300">
                    {Math.round(tuning.boomSheetPoint * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={tuning.boomSheetPoint}
                  onChange={(e) =>
                    props.onChangeTuning({ boomSheetPoint: Number(e.target.value) })
                  }
                  className="w-full accent-sky-400"
                />
              </label>

              <label className="block">
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-slate-300">Quête de mât</span>
                  <span className="font-mono-tabular text-sky-300">
                    {tuning.mastRakeDeg.toFixed(1)}°
                  </span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={18}
                  step={0.5}
                  value={tuning.mastRakeDeg}
                  onChange={(e) => props.onChangeTuning({ mastRakeDeg: Number(e.target.value) })}
                  className="w-full accent-sky-400"
                />
              </label>

              <label className="block">
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-slate-300">Pression pneus</span>
                  <span className="font-mono-tabular text-sky-300">
                    {tuning.tirePressureBar.toFixed(1)} bar
                  </span>
                </div>
                <input
                  type="range"
                  min={0.8}
                  max={2.6}
                  step={0.1}
                  value={tuning.tirePressureBar}
                  onChange={(e) =>
                    props.onChangeTuning({ tirePressureBar: Number(e.target.value) })
                  }
                  className="w-full accent-sky-400"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <div className="flex justify-between text-[10px] mb-1 text-slate-400">
                    <span>Pilote</span>
                    <span className="text-white">{tuning.pilotMassKg} kg</span>
                  </div>
                  <input
                    type="range"
                    min={45}
                    max={110}
                    value={tuning.pilotMassKg}
                    onChange={(e) =>
                      props.onChangeTuning({ pilotMassKg: Number(e.target.value) })
                    }
                    className="w-full accent-sky-400"
                  />
                </label>
                <label className="block">
                  <div className="flex justify-between text-[10px] mb-1 text-slate-400">
                    <span>Lest</span>
                    <span className="text-white">{tuning.ballastKg} kg</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={25}
                    value={tuning.ballastKg}
                    onChange={(e) => props.onChangeTuning({ ballastKg: Number(e.target.value) })}
                    className="w-full accent-sky-400"
                  />
                </label>
              </div>

              {/* Seat color & Sail Number */}
              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-slate-400">Couleur siège</span>
                <div className="flex items-center gap-1.5">
                  {SEAT_COLOR_PALETTE.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      title={c.label}
                      onClick={() => props.onChangeTuning({ seatColor: c.hex })}
                      className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                        tuning.seatColor === c.hex ? 'border-white scale-110' : 'border-white/25'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                </div>
              </div>
            </section>

            {/* Polaire & Bilan des forces */}
            <section className="space-y-2 pt-2 border-t border-white/10">
              <div className="text-[11px] font-semibold text-slate-300">
                Polaire de Vitesse ({wind.speedKts} kts)
              </div>
              <PolarChart
                points={polarPoints}
                currentTwaDeg={Math.abs(telemetry.trueWindRelDeg)}
                currentSpeedKmh={telemetry.speedKmh}
              />
              <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                <div className="p-2 rounded bg-slate-900 border border-white/10">
                  <div className="text-slate-400">Propulsion</div>
                  <div className="font-mono-tabular font-bold text-emerald-400">
                    {Math.round(telemetry.driveForceN)} N
                  </div>
                </div>
                <div className="p-2 rounded bg-slate-900 border border-white/10">
                  <div className="text-slate-400">Dérive latérale</div>
                  <div className="font-mono-tabular font-bold text-amber-300">
                    {Math.round(telemetry.lateralForceN)} N
                  </div>
                </div>
                <div className="p-2 rounded bg-slate-900 border border-white/10">
                  <div className="text-slate-400">Couple chav.</div>
                  <div className="font-mono-tabular font-bold text-rose-300">
                    {Math.round(telemetry.heelingMomentNm)} Nm
                  </div>
                </div>
                <div className="p-2 rounded bg-slate-900 border border-white/10">
                  <div className="text-slate-400">Rappel</div>
                  <div className="font-mono-tabular font-bold text-sky-300">
                    {Math.round(telemetry.rightingMomentNm)} Nm
                  </div>
                </div>
              </div>
            </section>
          </>
        )}
      </div>
    </aside>
  );
};
