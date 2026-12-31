import React, { useRef, useState } from 'react';
import {
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  Compass,
  Crosshair,
  Flag,
  Gauge,
  GraduationCap,
  LogIn,
  MapPin,
  Monitor,
  Palette,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Timer,
  Trophy,
  User,
  Users,
  Waves,
  Wind,
  Zap,
} from 'lucide-react';
import type { DailyChallengeSpec } from '../sim/leaderboard';
import type { IncomingChallenge } from '../sim/shareCard';
import { formatChrono } from './RaceChronoOverlay';
import {
  GYRO_SENSITIVITY_SPECS,
  type AppUiMode,
  type GyroSensitivityPreset,
  type GyroStatus,
  type MobileControlMode,
} from '../sim/mobileMotion';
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
import { useViewportLayout } from '../sim/useViewportLayout';
import { ClubLogo } from './ClubLogo';
import { ClubBookingCard } from './ClubBookingCard';
import { PWAInstallButton } from './PWAInstallButton';

export type QuickCourseMode =
  | 'free'
  | 'test_2'
  | 'test_3'
  | 'banane'
  | 'triangle'
  | 'isrr_banane'
  | 'isrr_trapeze';
export type WindChoicePreset = 'live' | 'ecole_14' | 'sport_22';
export type RideStylePreset = 'debutant' | 'normal' | 'sport';
export type StartCameraChoice = 'haute' | 'pilote' | 'dessus';

type WelcomeTab = 'play' | 'settings' | 'yacht';
type CourseGroup = 'free' | 'discovery' | 'club';

interface WelcomeOverlayProps {
  uiMode: AppUiMode;
  mobileControlMode: MobileControlMode;
  assistSheet: boolean;
  windChoice: WindChoicePreset;
  rideStyle: RideStylePreset;
  startCamera: StartCameraChoice;
  chronoEnabled: boolean;
  chronoLaps: number;
  activeSpotId: SpotId;
  weatherMap: Record<SpotId, SpotLiveWeather>;
  loadingWeather: boolean;
  customization: YachtCustomization;
  sandType: SandType;
  autoSandBySpot: boolean;
  courseMode: QuickCourseMode;
  onChangeUiMode: (mode: AppUiMode) => void;
  onChangeMobileControlMode: (mode: MobileControlMode) => void;
  onToggleAssistSheet: () => void;
  onChangeWindChoice: (preset: WindChoicePreset) => void;
  onChangeRideStyle: (style: RideStylePreset) => void;
  onChangeStartCamera: (cam: StartCameraChoice) => void;
  onToggleChronoEnabled: () => void;
  onChangeChronoLaps: (laps: number) => void;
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
  onOpenMultiplayerRace: () => void;
  dailyChallenge: DailyChallengeSpec;
  incomingChallenge: IncomingChallenge | null;
  pilotName: string;
  clubSignedIn: boolean;
  clubAuthBusy: boolean;
  clubAuthError: string | null;
  onChangePilotName: (name: string) => void;
  onSignInGoogle: () => void;
  onStartDailyChallenge: () => void;
  onStartSpeedRun30: () => void;
  onAcceptIncomingChallenge: () => void;
  onOpenLeaderboard: () => void;
  gyroStatus: GyroStatus;
  gyroSteer: number;
  gyroSensitivity: GyroSensitivityPreset;
  gyroInvertSteer: boolean;
  onActivateGyro: () => void;
  onCalibrateGyro: () => void;
  onResetGyroHorizontal: () => void;
  onChangeGyroSensitivity: (preset: GyroSensitivityPreset) => void;
  onToggleGyroInvert: () => void;
}

const DISCOVERY_COURSES: Array<{ id: QuickCourseMode; label: string; hint: string }> = [
  { id: 'test_2', label: '2 bouées', hint: 'Aller-retour simple' },
  { id: 'test_3', label: '3 bouées', hint: 'Petit triangle facile' },
];

const CLUB_COURSES: Array<{
  id: QuickCourseMode;
  label: string;
  hint: string;
  isrr?: boolean;
}> = [
  { id: 'banane', label: 'Grande Banane', hint: 'Aller-retour rapide' },
  { id: 'triangle', label: 'Grand Triangle', hint: '3 allures complètes' },
  { id: 'isrr_banane', label: 'Banane ISRR', hint: 'Officiel · Zones orange', isrr: true },
  { id: 'isrr_trapeze', label: 'Trapèze ISRR', hint: 'Officiel · 3 zones orange', isrr: true },
];

const COURSE_LABELS: Record<QuickCourseMode, string> = {
  free: 'Balade libre',
  test_2: 'Parcours 2 bouées',
  test_3: 'Parcours 3 bouées',
  banane: 'Grande Banane',
  triangle: 'Grand Triangle',
  isrr_banane: 'Banane ISRR',
  isrr_trapeze: 'Trapèze ISRR',
};

function getCourseGroup(mode: QuickCourseMode): CourseGroup {
  if (mode === 'free') return 'free';
  if (mode === 'test_2' || mode === 'test_3') return 'discovery';
  return 'club';
}

export const WelcomeOverlay: React.FC<WelcomeOverlayProps> = ({
  uiMode,
  mobileControlMode,
  assistSheet,
  windChoice,
  rideStyle,
  startCamera,
  chronoEnabled,
  chronoLaps,
  activeSpotId,
  weatherMap,
  loadingWeather,
  customization,
  sandType,
  autoSandBySpot,
  courseMode,
  onChangeUiMode,
  onChangeMobileControlMode,
  onToggleAssistSheet,
  onChangeWindChoice,
  onChangeRideStyle,
  onChangeStartCamera,
  onToggleChronoEnabled,
  onChangeChronoLaps,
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
  onOpenMultiplayerRace,
  dailyChallenge,
  incomingChallenge,
  pilotName,
  clubSignedIn,
  clubAuthBusy,
  clubAuthError,
  onChangePilotName,
  onSignInGoogle,
  onStartDailyChallenge,
  onStartSpeedRun30,
  onAcceptIncomingChallenge,
  onOpenLeaderboard,
  gyroStatus,
  gyroSteer,
  gyroSensitivity,
  gyroInvertSteer,
  onActivateGyro,
  onCalibrateGyro,
  onResetGyroHorizontal,
  onChangeGyroSensitivity,
  onToggleGyroInvert,
}) => {
  const { isShortLandscape } = useViewportLayout();
  const [activeTab, setActiveTab] = useState<WelcomeTab>('play');
  const [zeroSavedFlash, setZeroSavedFlash] = useState(false);
  const [showGyroAdvanced, setShowGyroAdvanced] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const isMobile = uiMode === 'mobile';
  const activeSpot = FRENCH_SPOTS.find((s) => s.id === activeSpotId) ?? FRENCH_SPOTS[0];
  const activeWeather = weatherMap[activeSpotId];
  const effectiveWindKts =
    windChoice === 'ecole_14'
      ? 14
      : windChoice === 'sport_22'
        ? 22
        : activeWeather?.windKts ?? 14;
  const recommendedSail = recommendSailSizeForWind(effectiveWindKts);
  const activeCourseGroup = getCourseGroup(courseMode);
  const activeCourseLabel = COURSE_LABELS[courseMode];
  const activeWindHex = getWindSpeedHex(effectiveWindKts);

  const selectTab = (tab: WelcomeTab) => {
    setActiveTab(tab);
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleSelectCourseGroup = (group: CourseGroup) => {
    if (group === 'free') {
      onSelectCourseMode('free');
    } else if (group === 'discovery') {
      if (courseMode !== 'test_2' && courseMode !== 'test_3') {
        onSelectCourseMode('test_2');
      }
    } else {
      if (
        courseMode !== 'banane' &&
        courseMode !== 'triangle' &&
        courseMode !== 'isrr_banane' &&
        courseMode !== 'isrr_trapeze'
      ) {
        onSelectCourseMode('banane');
      }
    }
  };

  const ctaLabel =
    courseMode !== 'free' && chronoEnabled
      ? `Départ Chrono · ${activeCourseLabel} (${chronoLaps}T)`
      : `C'est parti ! · ${activeCourseLabel}`;

  // =========================================================================
  // SHARED TAB 1 — NAVIGUER (Instinctive, Calm, Ready in 2 Seconds)
  // =========================================================================
  const renderPlayTab = () => (
    <div className="space-y-4">
      {/* Incoming Friend Challenge Banner (?defi=...) */}
      {incomingChallenge && (
        <div className="rounded-xl bg-emerald-500/16 border border-emerald-400/50 p-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-emerald-300">
              Défi de {incomingChallenge.challengerName}
            </div>
            <div className="font-display text-sm font-bold text-white truncate mt-0.5">
              {incomingChallenge.kind === 'speed30'
                ? incomingChallenge.targetSpeedKmh
                  ? `Battre ${incomingChallenge.targetSpeedKmh.toFixed(1)} km/h en 30s`
                  : 'Run Vitesse 30s'
                : incomingChallenge.targetTimeSec
                  ? `Battre ${formatChrono(incomingChallenge.targetTimeSec)} (${incomingChallenge.laps}T)`
                  : `Parcours Chrono (${incomingChallenge.laps}T)`}
            </div>
          </div>
          <button
            type="button"
            onClick={onAcceptIncomingChallenge}
            className="shrink-0 min-h-[40px] px-3.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display font-bold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-slate-950" aria-hidden="true" />
            Relever
          </button>
        </div>
      )}

      {/* STEP 1 — Choisis ta sortie (3 plain-French choices instead of 7 technical buttons) */}
      <div className="space-y-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
          Choisis ta sortie
        </h2>

        <div className="space-y-2">
          {/* Option 1: Balade libre */}
          <button
            type="button"
            onClick={() => handleSelectCourseGroup('free')}
            className={`w-full text-left px-3.5 py-3 rounded-xl border transition-colors cursor-pointer flex items-center justify-between gap-3 ${
              activeCourseGroup === 'free'
                ? 'bg-sky-500/18 border-sky-400 text-white'
                : 'bg-slate-900/85 border-white/10 text-slate-200 hover:border-white/25'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                  activeCourseGroup === 'free'
                    ? 'bg-sky-400 text-slate-950'
                    : 'bg-slate-800 text-sky-300'
                }`}
              >
                <Compass className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-sm font-bold leading-tight">Balade libre</div>
                <div className="text-xs text-slate-400 mt-0.5">
                  Toute la plage à ton rythme, sans bouées
                </div>
              </div>
            </div>
            {activeCourseGroup === 'free' && (
              <Check className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
            )}
          </button>

          {/* Option 2: Parcours découverte (2 ou 3 bouées) */}
          <div
            className={`rounded-xl border transition-colors overflow-hidden ${
              activeCourseGroup === 'discovery'
                ? 'bg-emerald-500/14 border-emerald-400/75 text-white'
                : 'bg-slate-900/85 border-white/10 text-slate-200 hover:border-white/25'
            }`}
          >
            <button
              type="button"
              onClick={() => handleSelectCourseGroup('discovery')}
              className="w-full text-left px-3.5 py-3 cursor-pointer flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                    activeCourseGroup === 'discovery'
                      ? 'bg-emerald-400 text-slate-950'
                      : 'bg-slate-800 text-emerald-300'
                  }`}
                >
                  <Flag className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="font-display text-sm font-bold leading-tight">
                    Parcours découverte
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    2 ou 3 bouées faciles pour prendre ses repères
                  </div>
                </div>
              </div>
              {activeCourseGroup === 'discovery' && (
                <Check className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
              )}
            </button>

            {activeCourseGroup === 'discovery' && (
              <div className="px-3.5 pb-3 pt-1 border-t border-white/8 grid grid-cols-2 gap-2">
                {DISCOVERY_COURSES.map((opt) => {
                  const selected = courseMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSelectCourseMode(opt.id)}
                      className={`min-h-[44px] px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        selected
                          ? 'bg-emerald-400 text-slate-950 border-emerald-300'
                          : 'bg-slate-950/70 text-slate-200 border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="text-xs font-bold leading-tight">{opt.label}</div>
                      <div
                        className={`text-[11px] mt-0.5 ${
                          selected ? 'text-slate-900' : 'text-slate-400'
                        }`}
                      >
                        {opt.hint}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Option 3: Parcours club & régate (Banane, Triangle, ISRR) */}
          <div
            className={`rounded-xl border transition-colors overflow-hidden ${
              activeCourseGroup === 'club'
                ? 'bg-amber-500/12 border-amber-400/75 text-white'
                : 'bg-slate-900/85 border-white/10 text-slate-200 hover:border-white/25'
            }`}
          >
            <button
              type="button"
              onClick={() => handleSelectCourseGroup('club')}
              className="w-full text-left px-3.5 py-3 cursor-pointer flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                    activeCourseGroup === 'club'
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-slate-800 text-amber-300'
                  }`}
                >
                  <Trophy className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="font-display text-sm font-bold leading-tight">
                    Parcours club &amp; régate
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    Grands circuits et parcours officiels ISRR
                  </div>
                </div>
              </div>
              {activeCourseGroup === 'club' && (
                <Check className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
              )}
            </button>

            {activeCourseGroup === 'club' && (
              <div className="px-3.5 pb-3 pt-1 border-t border-white/8 grid grid-cols-2 gap-2">
                {CLUB_COURSES.map((opt) => {
                  const selected = courseMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSelectCourseMode(opt.id)}
                      className={`min-h-[46px] px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        selected
                          ? opt.isrr
                            ? 'bg-orange-400 text-slate-950 border-orange-300'
                            : 'bg-sky-400 text-slate-950 border-sky-300'
                          : opt.isrr
                            ? 'bg-orange-950/35 text-orange-100 border-orange-400/30 hover:border-orange-400/60'
                            : 'bg-slate-950/70 text-slate-200 border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="text-xs font-bold leading-tight">{opt.label}</div>
                      <div
                        className={`text-[10px] mt-0.5 ${
                          selected
                            ? 'text-slate-900'
                            : opt.isrr
                              ? 'text-orange-200/80'
                              : 'text-slate-400'
                        }`}
                      >
                        {opt.hint}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Simple Chrono Toggle (only shown when a buoy course is selected) */}
        {courseMode !== 'free' && (
          <div className="rounded-xl bg-slate-900/90 border border-white/10 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={onToggleChronoEnabled}
              className="flex items-center gap-2 text-xs font-semibold text-white cursor-pointer"
            >
              <span
                className={`w-4 h-4 rounded flex items-center justify-center border transition-colors ${
                  chronoEnabled
                    ? 'bg-amber-400 border-amber-300 text-slate-950'
                    : 'bg-slate-950 border-white/25 text-transparent'
                }`}
              >
                <Check className="w-3 h-3" aria-hidden="true" />
              </span>
              <Timer className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
              <span>Chronométrer la sortie</span>
            </button>

            {chronoEnabled && (
              <div className="flex items-center gap-1">
                {[1, 2, 3, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => onChangeChronoLaps(n)}
                    className={`min-w-[30px] h-7 px-1.5 rounded-lg text-xs font-bold border cursor-pointer transition-colors ${
                      chronoLaps === n
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-slate-950 text-slate-300 border-white/10 hover:text-white'
                    }`}
                  >
                    {n}T
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* STEP 2 — Ta préparation actuelle (Glanceable 1-tap summary -> opens Settings tab) */}
      <button
        type="button"
        onClick={() => selectTab('settings')}
        className="w-full rounded-xl bg-slate-900/85 hover:bg-slate-800/90 border border-white/10 hover:border-white/20 px-3.5 py-2.5 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-bold text-white">
            <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-hidden="true" />
            <span className="truncate">{activeSpot.name}</span>
            <span className="text-slate-500" aria-hidden="true">·</span>
            <span className="font-mono-tabular shrink-0" style={{ color: activeWindHex }}>
              {Math.round(effectiveWindKts)} nds
            </span>
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5 truncate">
            Voile {customization.sailSizeId === '6.0' ? '6' : customization.sailSizeId} m² ·{' '}
            {assistSheet ? 'Voile assistée' : 'Voile manuelle'} ·{' '}
            {rideStyle === 'debutant' ? 'Doux' : rideStyle === 'sport' ? 'Sport' : 'Équilibré'}
          </div>
        </div>
        <span className="shrink-0 text-xs font-semibold text-sky-300 flex items-center gap-0.5">
          Régler
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
        </span>
      </button>

      {/* STEP 3 — Défis & Multijoueur (clean, scannable, non-intimidating) */}
      <div className="pt-3 border-t border-white/10 space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Défis &amp; Club
          </h2>
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="text-xs font-semibold text-amber-300 hover:text-amber-200 flex items-center gap-1 cursor-pointer"
          >
            <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
            Classement
          </button>
        </div>

        {/* Daily Challenge Row */}
        <div className="rounded-xl bg-amber-500/10 border border-amber-400/30 px-3.5 py-2.5 flex items-center justify-between gap-2.5">
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-amber-300 flex items-center gap-1">
              <Calendar className="w-3 h-3 shrink-0" aria-hidden="true" />
              Défi du Jour
            </div>
            <div className="text-xs font-semibold text-white truncate mt-0.5">
              {dailyChallenge.courseLabel} · {dailyChallenge.laps}{' '}
              {dailyChallenge.laps > 1 ? 'tours' : 'tour'} (Or ≤ {formatChrono(dailyChallenge.goldSec)})
            </div>
          </div>
          <button
            type="button"
            onClick={onStartDailyChallenge}
            className="shrink-0 min-h-[36px] px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-xs cursor-pointer"
          >
            Tenter
          </button>
        </div>

        {/* Speed 30s + Multiplayer side-by-side */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onStartSpeedRun30}
            className="min-h-[44px] px-3 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-sky-400/30 text-left flex items-center gap-2.5 transition-colors cursor-pointer"
          >
            <Zap className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <div className="text-xs font-bold text-white leading-tight">Vitesse 30s</div>
              <div className="text-[10px] text-slate-400 truncate">Record de pointe</div>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenMultiplayerRace}
            className="min-h-[44px] px-3 py-2 rounded-xl bg-emerald-500/12 hover:bg-emerald-500/20 border border-emerald-400/35 text-left flex items-center gap-2.5 transition-colors cursor-pointer"
          >
            <Users className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <div className="text-xs font-bold text-emerald-100 leading-tight">Multijoueur</div>
              <div className="text-[10px] text-emerald-200/75 truncate">Course entre amis</div>
            </div>
          </button>
        </div>
      </div>

      {/* Friendly Newcomer Bridge to Mode École */}
      <button
        type="button"
        onClick={() => onChangeUiMode('novice')}
        className="w-full rounded-xl bg-emerald-950/35 hover:bg-emerald-950/55 border border-emerald-400/25 px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <GraduationCap className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
          <span className="text-xs text-slate-200">
            Première fois ?{' '}
            <strong className="text-emerald-300 font-bold">Essayer le Mode École guidé</strong>
          </span>
        </div>
        <ChevronRight className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
      </button>

      {/* Real-world CVBM Lestrevet Club Showcase + Offline App Install */}
      <ClubBookingCard windKts={weatherMap.lestrevet?.windKts ?? effectiveWindKts} compact />
      <PWAInstallButton className="w-full" />
    </div>
  );

  // =========================================================================
  // SHARED TAB 2 — PLAGE & RÉGLAGES (Weather, Beach, Riding Feel, Sail, Sand, Gyro)
  // =========================================================================
  const renderSettingsTab = () => (
    <div className="space-y-5">
      {/* 1. Plage & Vent */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
            Plage &amp; Météo en direct
          </h2>
          <button
            type="button"
            onClick={onRefreshWeather}
            disabled={loadingWeather}
            className="text-xs font-semibold text-sky-300 hover:text-sky-200 flex items-center gap-1 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loadingWeather ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {loadingWeather ? 'Actualisation…' : 'Actualiser'}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {FRENCH_SPOTS.map((spot) => {
            const w = weatherMap[spot.id];
            const active = spot.id === activeSpotId;
            const kts = w?.windKts ?? spot.fallbackWindKts;
            const windHex = getWindSpeedHex(kts);
            return (
              <button
                key={spot.id}
                type="button"
                onClick={() => onSelectSpot(spot.id)}
                className={`min-h-[48px] text-left px-3 py-2 rounded-xl border transition-colors cursor-pointer ${
                  active
                    ? 'bg-sky-500/20 border-sky-400 text-white'
                    : 'bg-slate-900/90 border-white/10 text-slate-300 hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold truncate">{spot.name}</span>
                  <span
                    className="font-mono-tabular text-[11px] font-bold shrink-0"
                    style={{ color: windHex }}
                  >
                    {Math.round(kts)} nds
                  </span>
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-400 mt-0.5">
                  <span className="truncate">{spot.region}</span>
                  <span className="shrink-0 ml-1">
                    {formatCompassCardinal(w?.windFromDeg ?? spot.fallbackWindFromDeg)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Force du vent */}
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              {
                id: 'live',
                label: 'Vent réel',
                hint: `${Math.round(activeWeather?.windKts ?? 14)} nds`,
              },
              { id: 'ecole_14', label: 'Brise école', hint: '14 nds idéal' },
              { id: 'sport_22', label: 'Vent sport', hint: '22 nds vif' },
            ] as Array<{ id: WindChoicePreset; label: string; hint: string }>
          ).map((opt) => {
            const active = windChoice === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeWindChoice(opt.id)}
                className={`min-h-[46px] py-1.5 px-2 rounded-xl border text-center transition-colors cursor-pointer ${
                  active
                    ? 'bg-sky-400 text-slate-950 border-sky-300'
                    : 'bg-slate-900/90 border-white/10 text-slate-300 hover:border-white/25'
                }`}
              >
                <div className="text-xs font-bold leading-tight">{opt.label}</div>
                <div className={`text-[10px] mt-0.5 ${active ? 'text-slate-900' : 'text-slate-400'}`}>
                  {opt.hint}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Pilotage & Confort */}
      <div className="pt-4 border-t border-white/10 space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
          <Gauge className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
          Pilotage &amp; Aides
        </h2>

        {/* Style de conduite */}
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: 'debutant', label: 'Débutant', hint: 'Très stable' },
              { id: 'normal', label: 'Équilibré', hint: 'Feeling Ludic' },
              { id: 'sport', label: 'Sport', hint: 'Vif & gîte' },
            ] as Array<{ id: RideStylePreset; label: string; hint: string }>
          ).map((opt) => {
            const active = rideStyle === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeRideStyle(opt.id)}
                className={`min-h-[48px] py-2 px-2 rounded-xl border text-center transition-colors cursor-pointer ${
                  active
                    ? 'bg-sky-400/20 border-sky-400 text-white'
                    : 'bg-slate-900/90 border-white/10 text-slate-300 hover:border-white/25'
                }`}
              >
                <div className="text-xs font-bold leading-tight">{opt.label}</div>
                <div className="text-[10px] text-slate-400 mt-0.5">{opt.hint}</div>
              </button>
            );
          })}
        </div>

        {/* Voile assistée */}
        <button
          type="button"
          onClick={onToggleAssistSheet}
          className={`w-full min-h-[46px] px-3.5 py-2 rounded-xl border flex items-center justify-between gap-2 transition-colors cursor-pointer ${
            assistSheet
              ? 'bg-emerald-500/18 border-emerald-400/50 text-emerald-100'
              : 'bg-slate-900/90 border-white/10 text-slate-200 hover:border-white/25'
          }`}
        >
          <div className="flex items-center gap-2 text-left">
            <Sparkles className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
            <div>
              <div className="text-xs font-bold leading-tight">Voile assistée</div>
              <div className="text-[10px] text-slate-400">
                {assistSheet
                  ? 'La voile se règle toute seule (idéal pour débuter)'
                  : 'Tu règles toi-même l’écoute (Z/S ou glisser)'}
              </div>
            </div>
          </div>
          <span
            className={`text-xs font-bold shrink-0 ${
              assistSheet ? 'text-emerald-300' : 'text-slate-400'
            }`}
          >
            {assistSheet ? 'Auto' : 'Manuelle'}
          </span>
        </button>

        {/* Caméra de départ */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
            <Camera className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            Caméra au départ
          </span>
          <div className="grid grid-cols-3 gap-1 bg-slate-900 border border-white/10 rounded-xl p-1 flex-1 max-w-[230px]">
            {(
              [
                { id: 'haute', label: 'Suivi' },
                { id: 'pilote', label: 'Pilote' },
                { id: 'dessus', label: 'Dessus' },
              ] as Array<{ id: StartCameraChoice; label: string }>
            ).map((cam) => (
              <button
                key={cam.id}
                type="button"
                onClick={() => onChangeStartCamera(cam.id)}
                className={`min-h-[34px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  startCamera === cam.id
                    ? 'bg-sky-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {cam.label}
              </button>
            ))}
          </div>
        </div>

        {/* Mobile Controls (Touch / Gyro) */}
        {isMobile && (
          <div className="pt-2 space-y-2.5">
            <div className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
              Commandes smartphone
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'touch', label: 'Tactile', hint: 'Pouces' },
                  { id: 'gyro_steer', label: 'Gyro + Pouce', hint: 'Inclinaison' },
                  { id: 'gyro_full', label: 'Gyro complet', hint: 'Tout incliné' },
                ] as Array<{ id: MobileControlMode; label: string; hint: string }>
              ).map((opt) => {
                const active = mobileControlMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onChangeMobileControlMode(opt.id);
                      if (opt.id !== 'touch') {
                        onActivateGyro();
                        setShowGyroAdvanced(true);
                      }
                    }}
                    className={`min-h-[48px] px-2 py-2 rounded-xl border text-center transition-colors cursor-pointer ${
                      active
                        ? 'bg-sky-400 text-slate-950 border-sky-300'
                        : 'bg-slate-900/90 border-white/10 text-slate-300'
                    }`}
                  >
                    <div className="text-xs font-bold leading-tight">{opt.label}</div>
                    <div
                      className={`text-[10px] mt-0.5 ${active ? 'text-slate-900' : 'text-slate-400'}`}
                    >
                      {opt.hint}
                    </div>
                  </button>
                );
              })}
            </div>

            {mobileControlMode !== 'touch' && (
              <div className="rounded-xl bg-slate-900/90 border border-white/10 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowGyroAdvanced((v) => !v)}
                    className="text-xs font-bold text-sky-300 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
                    Calibration gyroscope
                  </button>
                  <span
                    className={`text-[11px] font-semibold ${
                      gyroStatus === 'active' ? 'text-emerald-300' : 'text-slate-400'
                    }`}
                  >
                    {gyroStatus === 'active'
                      ? 'Capteur actif'
                      : gyroStatus === 'denied'
                        ? 'Refusé'
                        : gyroStatus === 'no_sensor'
                          ? 'Indisponible'
                          : 'En veille'}
                  </span>
                </div>

                {showGyroAdvanced && (
                  <div className="space-y-2.5 pt-1">
                    {gyroStatus !== 'active' ? (
                      <button
                        type="button"
                        onClick={onActivateGyro}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-sky-500/20 border border-sky-400/45 text-sky-100 text-xs font-bold cursor-pointer"
                      >
                        Activer &amp; tester le gyroscope
                      </button>
                    ) : (
                      <>
                        <div className="flex items-center justify-between text-[11px] font-bold">
                          <span className="text-slate-400">← Gauche</span>
                          <span className="font-mono-tabular text-white">
                            {Math.round(gyroSteer * 100)}%
                          </span>
                          <span className="text-slate-400">Droite →</span>
                        </div>
                        <div className="relative h-2.5 rounded-full bg-slate-950 border border-white/10 overflow-hidden">
                          <div
                            className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-white/30 -ml-px"
                            aria-hidden="true"
                          />
                          <div
                            className="absolute top-0 bottom-0 bg-sky-400 transition-all duration-75"
                            style={{
                              left: gyroSteer >= 0 ? '50%' : `${50 + gyroSteer * 50}%`,
                              width: `${Math.abs(gyroSteer) * 50}%`,
                            }}
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onCalibrateGyro();
                              setZeroSavedFlash(true);
                              window.setTimeout(() => setZeroSavedFlash(false), 1400);
                            }}
                            className={`min-h-[40px] px-2.5 rounded-xl border text-xs font-bold cursor-pointer ${
                              zeroSavedFlash
                                ? 'bg-emerald-400 border-emerald-300 text-slate-950'
                                : 'bg-emerald-500/18 border-emerald-400/45 text-emerald-100'
                            }`}
                          >
                            {zeroSavedFlash ? 'Zéro enregistré ✓' : 'Définir Zéro'}
                          </button>
                          <button
                            type="button"
                            onClick={onResetGyroHorizontal}
                            className="min-h-[40px] px-2.5 rounded-xl bg-slate-950 border border-white/10 text-slate-200 text-xs font-semibold cursor-pointer"
                          >
                            Horizontale 0°
                          </button>
                        </div>
                      </>
                    )}

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-300">Sensibilité</span>
                      <div className="grid grid-cols-3 gap-1 bg-slate-950 border border-white/10 rounded-xl p-1 flex-1 max-w-[210px]">
                        {(['doux', 'precis', 'vif'] as GyroSensitivityPreset[]).map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => onChangeGyroSensitivity(preset)}
                            className={`min-h-[34px] rounded-lg text-xs font-bold cursor-pointer ${
                              gyroSensitivity === preset
                                ? 'bg-sky-400 text-slate-950'
                                : 'text-slate-300'
                            }`}
                          >
                            {GYRO_SENSITIVITY_SPECS[preset].label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={onToggleGyroInvert}
                      className={`w-full min-h-[40px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-between cursor-pointer ${
                        gyroInvertSteer
                          ? 'bg-amber-400/18 border-amber-400/45 text-amber-100'
                          : 'bg-slate-950 border-white/10 text-slate-300'
                      }`}
                    >
                      <span>Sens gauche / droite</span>
                      <span className="font-bold">{gyroInvertSteer ? 'Inversé' : 'Normal'}</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. Surface de voile & Sable */}
      <div className="pt-4 border-t border-white/10 space-y-3.5">
        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Wind className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              Surface de voile
            </h2>
            <span className="text-[11px] text-slate-400">
              Pour <strong className="text-white font-mono-tabular">{Math.round(effectiveWindKts)} nds</strong>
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
                  className={`min-h-[52px] py-2 px-1.5 rounded-xl border text-center transition-colors cursor-pointer ${
                    active
                      ? 'bg-sky-400 text-slate-950 border-sky-300'
                      : 'bg-slate-900/90 border-white/10 text-slate-200 hover:border-white/25'
                  }`}
                >
                  <div className="font-display text-sm font-bold leading-none">
                    {sail.shortLabel} m²
                  </div>
                  <div
                    className={`text-[10px] font-semibold mt-1 ${
                      active ? 'text-slate-900' : ideal ? 'text-emerald-300' : 'text-slate-400'
                    }`}
                  >
                    {ideal ? 'Conseillée' : `${sail.recommendedWindMinKts}+ nds`}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Waves className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
              Sable de la plage
            </span>
            <button
              type="button"
              onClick={onToggleAutoSand}
              className={`text-[11px] font-semibold cursor-pointer ${
                autoSandBySpot ? 'text-emerald-300' : 'text-slate-400 hover:text-white'
              }`}
            >
              {autoSandBySpot ? 'Auto selon plage' : 'Manuel'}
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
                  className={`min-h-[40px] px-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-amber-400/20 border-amber-300 text-white'
                      : 'bg-slate-900/90 border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  {sand.shortLabel}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );

  // =========================================================================
  // SHARED TAB 3 — MON CHAR & PROFIL (Live 3D Preview Right Beside It)
  // =========================================================================
  const renderYachtTab = () => (
    <div className="space-y-5">
      {/* Pilot Name & Optional Club Google Sync */}
      <div className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
          <User className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
          Mon profil pilote
        </h2>

        <div className="rounded-xl bg-slate-900/90 border border-white/10 p-3 space-y-2.5">
          <div className="flex items-center gap-2 bg-slate-950 border border-white/12 rounded-lg px-3 min-h-[42px]">
            <User className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
            <input
              type="text"
              maxLength={20}
              value={pilotName}
              onChange={(e) => onChangePilotName(e.target.value)}
              placeholder="Ton prénom (pour le classement)"
              aria-label="Prénom du pilote pour le classement"
              className="w-full bg-transparent text-sm font-semibold text-white placeholder:text-slate-500 focus:outline-none"
            />
          </div>

          {clubSignedIn ? (
            <div className="px-3 py-2 rounded-lg bg-emerald-500/15 border border-emerald-400/40 text-xs font-semibold text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
              Connecté · Tes records sont enregistrés au classement du club
            </div>
          ) : (
            <button
              type="button"
              onClick={onSignInGoogle}
              disabled={clubAuthBusy}
              className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-white hover:bg-slate-100 text-slate-950 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-colors"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {clubAuthBusy
                ? 'Connexion en cours…'
                : 'Se connecter avec Google (enregistrer mes records)'}
            </button>
          )}
          {clubAuthError && <div className="text-xs text-rose-300">{clubAuthError}</div>}
        </div>
      </div>

      {/* Hull Color & Sail Number */}
      <div className="pt-4 border-t border-white/10 space-y-4">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
          <Palette className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
          Mon Seagull Ludic (aperçu 3D en direct)
        </h2>

        <div>
          <div className="text-xs font-semibold text-slate-300 mb-2">
            Couleur du siège &amp; garde-boue
          </div>
          <div className="flex items-center justify-between gap-2 max-w-[300px]">
            {HULL_COLOR_PALETTE.map((swatch) => {
              const selected = customization.hullColor.toLowerCase() === swatch.hex.toLowerCase();
              return (
                <button
                  key={swatch.hex}
                  type="button"
                  onClick={() => onChangeHullColor(swatch.hex)}
                  title={swatch.label}
                  aria-label={`Coque ${swatch.label}`}
                  className={`w-9 h-9 rounded-full border-2 flex items-center justify-center transition-transform cursor-pointer ${
                    selected ? 'border-sky-300 scale-110' : 'border-white/25 hover:scale-105'
                  }`}
                  style={{ backgroundColor: swatch.hex }}
                >
                  {selected && (
                    <Check
                      className={`w-4 h-4 ${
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

        <div className="flex items-center justify-between gap-3">
          <label htmlFor="welcome-sail-num" className="text-xs font-semibold text-slate-300">
            Numéro de voile
          </label>
          <input
            id="welcome-sail-num"
            type="text"
            maxLength={9}
            value={customization.sailNumber}
            onChange={(e) => onChangeSailNumber(e.target.value.toUpperCase())}
            placeholder="CVBM 29"
            className="w-36 min-h-[42px] px-3 rounded-xl bg-slate-900 border border-white/15 focus:border-sky-400 focus:outline-none font-display text-sm font-bold tracking-wider text-white uppercase text-center"
          />
        </div>

        <div>
          <div className="text-xs font-semibold text-slate-300 mb-2">Couleurs de la voile</div>
          <div className="grid grid-cols-2 gap-2">
            {SAIL_COLOR_THEMES.map((theme) => {
              const selected = customization.sailThemeId === theme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => onChangeSailTheme(theme.id, theme.primaryHex, theme.accentHex)}
                  className={`min-h-[44px] px-3 py-2 rounded-xl border flex items-center gap-2.5 transition-colors cursor-pointer ${
                    selected
                      ? 'bg-sky-500/20 border-sky-400 text-white'
                      : 'bg-slate-900/90 border-white/10 text-slate-200 hover:border-white/25'
                  }`}
                >
                  <span className="flex w-5 h-5 rounded-md overflow-hidden border border-white/20 shrink-0">
                    <span className="w-1/2 h-full" style={{ backgroundColor: theme.primaryHex }} />
                    <span className="w-1/2 h-full" style={{ backgroundColor: theme.accentHex }} />
                  </span>
                  <span className="text-xs font-semibold truncate">{theme.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );

  // =========================================================================
  // SHARED 3-TAB BAR
  // =========================================================================
  const renderTabBar = () => (
    <div className="shrink-0 px-3.5 py-2 border-b border-white/10 bg-[#080e18]">
      <div
        role="tablist"
        aria-label="Sections du menu Plage et Club"
        className="grid grid-cols-3 gap-1 bg-slate-900 p-1 rounded-xl border border-white/10"
      >
        {(
          [
            { id: 'play', label: 'Naviguer', icon: Compass },
            { id: 'settings', label: 'Réglages', icon: SlidersHorizontal },
            { id: 'yacht', label: 'Mon Char', icon: Palette },
          ] as Array<{ id: WelcomeTab; label: string; icon: React.ComponentType<{ className?: string }> }>
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => selectTab(tab.id)}
              className={`min-h-[38px] px-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                active ? 'bg-sky-400 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  // =========================================================================
  // MOBILE LAYOUT — Bottom Sheet with Live 3D Yacht Window Above
  // =========================================================================
  if (isMobile) {
    return (
      <div className="fixed inset-0 z-30 pointer-events-none flex flex-col justify-end">
        {/* Compact Top Floating Club Badge & Mode Switcher */}
        <div
          className="fixed inset-x-0 top-0 z-10 px-3 flex items-center justify-between gap-2 pointer-events-none"
          style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}
        >
          <div className="pointer-events-auto flex items-center gap-2 rounded-2xl bg-[#0b121e]/92 border border-white/15 pl-1.5 pr-3 py-1 shadow-lg">
            <ClubLogo size={28} variant="mark" />
            <div className="leading-tight">
              <div className="font-display text-xs font-bold text-white">Plage &amp; Club</div>
              <div className="text-[10px] text-sky-300">
                {activeSpot.name} · {Math.round(effectiveWindKts)} nds
              </div>
            </div>
          </div>

          <div className="pointer-events-auto flex items-center gap-1 rounded-2xl bg-[#0b121e]/92 border border-white/15 p-1 shadow-lg">
            <button
              type="button"
              onClick={() => onChangeUiMode('novice')}
              className="min-h-[34px] px-2.5 rounded-xl text-[11px] font-bold text-emerald-300 hover:text-white flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <GraduationCap className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              École
            </button>
            <button
              type="button"
              onClick={() => onChangeUiMode('pc')}
              className="min-h-[34px] px-2.5 rounded-xl text-[11px] font-bold text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Monitor className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              PC
            </button>
          </div>
        </div>

        {/* Clean Bottom Sheet leaving live 3D yacht visible above */}
        <section
          aria-label="Menu Plage et Club"
          className={`pointer-events-auto w-full bg-[#0b121e]/96 border-t border-white/15 rounded-t-3xl text-slate-100 shadow-2xl flex flex-col overflow-hidden ${
            activeTab === 'yacht'
              ? isShortLandscape
                ? 'max-h-[68dvh]'
                : 'max-h-[58dvh]'
              : isShortLandscape
                ? 'max-h-[80dvh]'
                : 'max-h-[72dvh]'
          }`}
        >
          <div className="w-10 h-1 rounded-full bg-white/20 mx-auto mt-2 mb-1 shrink-0" />
          {renderTabBar()}

          <div
            ref={scrollContainerRef}
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-3.5"
            style={{ WebkitOverflowScrolling: 'touch' }}
          >
            {activeTab === 'play' && renderPlayTab()}
            {activeTab === 'settings' && renderSettingsTab()}
            {activeTab === 'yacht' && renderYachtTab()}
          </div>

          <div
            className="shrink-0 px-4 pt-2.5 border-t border-white/10 bg-[#080e18]"
            style={{
              paddingBottom: isShortLandscape
                ? 'max(0.5rem, env(safe-area-inset-bottom))'
                : 'max(0.75rem, env(safe-area-inset-bottom))',
            }}
          >
            <button
              type="button"
              onClick={onStartSailing}
              className={`w-full px-5 rounded-2xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-display font-extrabold tracking-wide flex items-center justify-center gap-2 shadow-lg shadow-sky-400/15 active:scale-[0.98] transition-transform cursor-pointer ${
                isShortLandscape ? 'min-h-[44px] text-sm' : 'min-h-[52px] text-[15px]'
              }`}
            >
              <Play className="w-4 h-4 fill-slate-950 shrink-0" aria-hidden="true" />
              <span className="truncate">{ctaLabel}</span>
            </button>
          </div>
        </section>
      </div>
    );
  }

  // =========================================================================
  // DESKTOP LAYOUT — Calm Left Panel over Live 3D Orbiting Yacht on Right
  // =========================================================================
  return (
    <div
      className="fixed inset-0 z-30 pointer-events-none flex items-stretch p-3 sm:p-5"
      style={{
        paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
      }}
    >
      <section
        aria-label="Menu Plage et Club"
        className="w-full max-w-[448px] h-full min-h-0 flex flex-col bg-[#0b121e]/95 border border-white/14 rounded-2xl text-slate-100 shadow-2xl pointer-events-auto overflow-hidden"
      >
        {/* Clean Brand Header */}
        <div className="shrink-0 bg-white border-b border-amber-400/40">
          <div className="px-4 py-2 flex items-center justify-center">
            <ClubLogo variant="banner" size={56} />
          </div>
          <div className="bg-[#0b121e] px-4 py-2 flex items-center justify-between gap-2 border-t border-white/10">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-300 truncate">
              <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Plage &amp; Club · {activeSpot.name}</span>
            </div>

            {/* Clean Mode Switcher: PC | Mobile | Mode École */}
            <div className="flex items-center gap-1 bg-slate-900 p-0.5 rounded-lg border border-white/10 shrink-0">
              <button
                type="button"
                onClick={() => onChangeUiMode('pc')}
                className="px-2 py-1 rounded-md text-[11px] font-bold bg-sky-400 text-slate-950 flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Monitor className="w-3 h-3 shrink-0" aria-hidden="true" />
                PC
              </button>
              <button
                type="button"
                onClick={() => onChangeUiMode('mobile')}
                className="px-2 py-1 rounded-md text-[11px] font-semibold text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Smartphone className="w-3 h-3 shrink-0" aria-hidden="true" />
                Mobile
              </button>
              <button
                type="button"
                onClick={() => onChangeUiMode('novice')}
                className="px-2 py-1 rounded-md text-[11px] font-bold text-emerald-300 hover:text-white hover:bg-emerald-500/15 flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <GraduationCap className="w-3 h-3 shrink-0" aria-hidden="true" />
                École
              </button>
            </div>
          </div>
        </div>

        {/* 3 Clear Tabs: Naviguer | Réglages | Mon Char */}
        {renderTabBar()}

        {/* Breathable Content Area */}
        <div
          ref={scrollContainerRef}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-5 py-4"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          {activeTab === 'play' && renderPlayTab()}
          {activeTab === 'settings' && renderSettingsTab()}
          {activeTab === 'yacht' && renderYachtTab()}
        </div>

        {/* Single Clear Sticky Launch CTA */}
        <div className="px-4 sm:px-5 py-3.5 border-t border-white/10 bg-[#080e18] shrink-0">
          <button
            type="button"
            onClick={onStartSailing}
            className="w-full min-h-[48px] py-3 px-4 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-display font-extrabold text-sm tracking-wide flex items-center justify-center gap-2 shadow-lg shadow-sky-400/15 transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4 fill-slate-950 shrink-0" aria-hidden="true" />
            <span className="truncate">{ctaLabel}</span>
          </button>
        </div>
      </section>
    </div>
  );
};
