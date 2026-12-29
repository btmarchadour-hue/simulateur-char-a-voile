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

export type QuickCourseMode = 'free' | 'test_2' | 'test_3' | 'banane' | 'triangle';
export type WindChoicePreset = 'live' | 'ecole_14' | 'sport_22';
export type RideStylePreset = 'debutant' | 'normal' | 'sport';
export type StartCameraChoice = 'haute' | 'pilote' | 'dessus';

type MobileWelcomeTab = 'play' | 'settings' | 'yacht';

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

const TEST_COURSE_OPTIONS: Array<{ id: QuickCourseMode; label: string; hint: string }> = [
  { id: 'free', label: 'Plage libre', hint: 'Sans bouées' },
  { id: 'test_2', label: 'Test 2 bouées', hint: 'Prise en main' },
  { id: 'test_3', label: 'Test 3 bouées', hint: 'Mini-triangle' },
];

const RACE_COURSE_OPTIONS: Array<{ id: QuickCourseMode; label: string; hint: string }> = [
  { id: 'banane', label: 'Grande Banane', hint: 'Aller-retour rapide' },
  { id: 'triangle', label: 'Grand Triangle', hint: '3 allures complètes' },
];

const ALL_MOBILE_COURSES: Array<{ id: QuickCourseMode; label: string; hint: string }> = [
  { id: 'test_2', label: 'Test 2 bouées', hint: 'Prise en main' },
  { id: 'test_3', label: 'Test 3 bouées', hint: 'Mini-triangle' },
  { id: 'banane', label: 'Grande Banane', hint: 'Aller-retour' },
  { id: 'triangle', label: 'Grand Triangle', hint: '3 allures' },
  { id: 'free', label: 'Plage libre', hint: 'Navigation libre sans bouées' },
];

const MOBILE_CONTROL_LABELS: Record<MobileControlMode, string> = {
  gyro_full: 'Gyro complet',
  gyro_steer: 'Gyro + Pouce',
  touch: '100% Tactile',
};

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
  const [mobileTab, setMobileTab] = useState<MobileWelcomeTab>('play');
  const [zeroSavedFlash, setZeroSavedFlash] = useState(false);
  const mobileScrollRef = useRef<HTMLDivElement | null>(null);

  const activeSpot = FRENCH_SPOTS.find((s) => s.id === activeSpotId) ?? FRENCH_SPOTS[0];
  const activeWeather = weatherMap[activeSpotId];
  const effectiveWindKts =
    windChoice === 'ecole_14'
      ? 14
      : windChoice === 'sport_22'
        ? 22
        : (activeWeather?.windKts ?? activeSpot.fallbackWindKts);
  const effectiveWindCardinal = formatCompassCardinal(
    activeWeather?.windFromDeg ?? activeSpot.fallbackWindFromDeg
  );
  const recommendedSail = recommendSailSizeForWind(effectiveWindKts);
  const activeCourseLabel =
    ALL_MOBILE_COURSES.find((c) => c.id === courseMode)?.label ?? 'Plage libre';
  const activeSail = SAIL_SIZE_LIST.find((s) => s.id === customization.sailSizeId);

  const handleSelectMobileTab = (nextTab: MobileWelcomeTab) => {
    setMobileTab(nextTab);
    if (mobileScrollRef.current) {
      mobileScrollRef.current.scrollTop = 0;
    }
  };

  // =========================================================================
  // MOBILE-FIRST HOME SCREEN — Crisp, airy, 3-tab flow & 60fps native scroll
  // =========================================================================
  if (uiMode === 'mobile') {
    const isYachtPreview = mobileTab === 'yacht';
    const isLandscapeDock = isShortLandscape && isYachtPreview;

    return (
      <div
        className={`fixed inset-0 z-30 flex ${
          isLandscapeDock
            ? 'pointer-events-none flex-row justify-end items-stretch'
            : isYachtPreview
              ? 'pointer-events-none flex-col justify-end'
              : isShortLandscape
                ? 'pointer-events-auto flex-col bg-[#09101c]'
                : 'pointer-events-auto flex-col bg-[#09101c] md:bg-transparent md:items-center md:justify-center md:p-4'
        }`}
      >
        {/* Slim Floating Header when viewing the Live 3D Yacht on "Mon Char" */}
        {isYachtPreview && (
          <header
            className="fixed top-0 z-10 pointer-events-auto flex items-center justify-between gap-2 pb-2.5 bg-gradient-to-b from-[#09101c]/90 via-[#09101c]/55 to-transparent"
            style={{
              left: 0,
              right: isLandscapeDock ? 'min(340px, 48vw)' : 0,
              paddingTop: isLandscapeDock
                ? 'max(0.45rem, env(safe-area-inset-top))'
                : 'max(0.65rem, env(safe-area-inset-top))',
              paddingLeft: 'max(1rem, env(safe-area-inset-left))',
              paddingRight: isLandscapeDock ? '0.75rem' : 'max(1rem, env(safe-area-inset-right))',
            }}
          >
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <ClubLogo variant="mark" size={isLandscapeDock ? 26 : 30} />
              <div className="min-w-0">
                <div className="font-display text-sm font-bold text-white leading-tight truncate">
                  Mon Seagull Ludic
                </div>
                <div className="text-[11px] font-medium text-sky-200/90 truncate">
                  Aperçu 3D · {activeSpot.name}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onChangeUiMode('novice')}
                className={`${
                  isLandscapeDock ? 'min-h-[36px] px-2.5' : 'min-h-[40px] px-3'
                } rounded-xl bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 text-xs font-bold flex items-center gap-1 whitespace-nowrap active:scale-[0.97] transition-transform cursor-pointer`}
                aria-label="Ouvrir le mode École et Pédagogie"
              >
                École
              </button>
              <button
                type="button"
                onClick={() => onChangeUiMode('pc')}
                className={`${
                  isLandscapeDock ? 'min-h-[36px] px-2.5' : 'min-h-[40px] px-3'
                } rounded-xl bg-[#0b1322]/90 border border-white/15 text-slate-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap active:scale-[0.97] transition-transform cursor-pointer`}
                aria-label="Basculer vers l'interface PC"
              >
                <Monitor className="w-3.5 h-3.5 text-sky-300 shrink-0" aria-hidden="true" />
                PC
              </button>
            </div>
          </header>
        )}

        {/* Main Mobile Container (Full-screen solid on Jouer/Réglages; right-docked in landscape or bottom sheet in portrait on Mon Char) */}
        <section
          aria-label="Accueil Mobile Char à Voile du Bout du Monde"
          className={`pointer-events-auto flex flex-col text-slate-100 bg-[#0a111d] overflow-hidden ${
            isLandscapeDock
              ? 'w-[min(340px,48vw)] h-full rounded-l-3xl border-l border-white/15 shadow-2xl'
              : isYachtPreview
                ? 'w-full max-w-lg mx-auto h-[52dvh] min-h-[260px] max-h-[460px] rounded-t-3xl border-t border-x border-white/15 shadow-2xl'
                : isShortLandscape
                  ? 'w-full h-full'
                  : 'w-full h-full md:max-w-lg md:h-[min(860px,92dvh)] md:rounded-3xl md:border md:border-white/14 md:shadow-2xl'
          }`}
          style={{
            paddingLeft:
              !isYachtPreview && isShortLandscape ? 'env(safe-area-inset-left)' : undefined,
            paddingRight: isShortLandscape ? 'env(safe-area-inset-right)' : undefined,
          }}
        >
          {/* Compact Single-Row Top Header (Only on Jouer & Réglages — keeps sticky chrome ultra-lean) */}
          {!isYachtPreview && (
            <header
              className="shrink-0 px-4 pb-2 flex items-center justify-between gap-3 border-b border-white/8 bg-[#0a111d]"
              style={{
                paddingTop: isShortLandscape
                  ? 'max(0.45rem, env(safe-area-inset-top))'
                  : 'max(0.65rem, env(safe-area-inset-top))',
              }}
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <ClubLogo variant="mark" size={isShortLandscape ? 28 : 32} />
                <div className="min-w-0">
                  <h1 className="font-display text-[15px] font-bold text-white leading-tight truncate">
                    CVBM · Lestrevet
                  </h1>
                  <div className="text-xs font-medium text-slate-400 flex items-center gap-1.5 truncate mt-0.5">
                    <span className="truncate">{activeSpot.name}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className="font-mono-tabular font-semibold shrink-0"
                      style={{ color: getWindSpeedHex(effectiveWindKts) }}
                    >
                      {Math.round(effectiveWindKts)} nds {effectiveWindCardinal}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onChangeUiMode('novice')}
                  className={`${
                    isShortLandscape ? 'min-h-[36px] px-2.5' : 'min-h-[40px] px-3'
                  } rounded-xl bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 text-xs font-bold flex items-center gap-1 whitespace-nowrap active:scale-[0.97] transition-transform cursor-pointer`}
                  aria-label="Ouvrir le mode École et Pédagogie"
                >
                  École
                </button>
                <button
                  type="button"
                  onClick={() => onChangeUiMode('pc')}
                  className={`${
                    isShortLandscape ? 'min-h-[36px] px-2.5' : 'min-h-[40px] px-3'
                  } rounded-xl bg-slate-900 border border-white/12 text-slate-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap active:scale-[0.97] transition-transform cursor-pointer`}
                  aria-label="Basculer vers l'interface PC"
                >
                  <Monitor className="w-3.5 h-3.5 text-sky-300 shrink-0" aria-hidden="true" />
                  PC
                </button>
              </div>
            </header>
          )}

          {/* Grab handle affordance on the Portrait 3D-peek Bottom Sheet */}
          {isYachtPreview && !isLandscapeDock && (
            <div className="shrink-0 pt-2.5 pb-1 flex justify-center">
              <div className="w-10 h-1 rounded-full bg-white/20" aria-hidden="true" />
            </div>
          )}

          {/* Clean 3-Tab Segmented Switcher — Instant 0ms switching, comfortable touch targets */}
          <div
            className="shrink-0 px-4 pb-2 bg-[#0a111d]"
            style={{
              paddingTop: isLandscapeDock
                ? 'max(0.5rem, env(safe-area-inset-top))'
                : isShortLandscape
                  ? '0.45rem'
                  : '0.625rem',
            }}
          >
            <div
              role="tablist"
              aria-label="Sections d'accueil"
              className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-slate-900/95 border border-white/8"
            >
              {(
                [
                  { id: 'play', label: 'Jouer', icon: Flag },
                  { id: 'settings', label: 'Réglages', icon: SlidersHorizontal },
                  { id: 'yacht', label: 'Mon Char', icon: Palette },
                ] as Array<{
                  id: MobileWelcomeTab;
                  label: string;
                  icon: React.FC<{ className?: string }>;
                }>
              ).map((tab) => {
                const Icon = tab.icon;
                const active = mobileTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => handleSelectMobileTab(tab.id)}
                    className={`min-h-[40px] rounded-xl text-[13px] font-bold flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98] cursor-pointer ${
                      active
                        ? 'bg-sky-400 text-slate-950 shadow-sm'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Native Momentum Scrollable Body */}
          <div
            ref={mobileScrollRef}
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y px-4 pt-2 pb-5"
            style={{ WebkitOverflowScrolling: 'touch' }}
          >
            {/* ==================== TAB 1 : JOUER ==================== */}
            {mobileTab === 'play' && (
              <div className="space-y-5">
                {/* Incoming Friend Challenge Banner (?defi=...) */}
                {incomingChallenge && (
                  <div className="rounded-2xl bg-emerald-500/14 border border-emerald-400/50 p-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-300">
                        Défi de {incomingChallenge.challengerName}
                      </div>
                      <div className="font-display text-sm font-bold text-white mt-0.5 truncate">
                        {incomingChallenge.kind === 'speed30'
                          ? incomingChallenge.targetSpeedKmh
                            ? `Battre ${incomingChallenge.targetSpeedKmh.toFixed(1)} km/h en 30s`
                            : 'Chasse à la Vitesse 30s'
                          : incomingChallenge.targetTimeSec
                            ? `Battre ${formatChrono(incomingChallenge.targetTimeSec)} (${incomingChallenge.laps}T)`
                            : `Parcours Chrono (${incomingChallenge.laps}T)`}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={onAcceptIncomingChallenge}
                      className="shrink-0 min-h-[44px] px-4 rounded-xl bg-emerald-400 text-slate-950 font-display font-bold text-xs flex items-center gap-1.5 active:scale-[0.97] transition-transform cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-slate-950" aria-hidden="true" />
                      Relever
                    </button>
                  </div>
                )}

                {/* 1-Line Pilot Name & Auto Club Publishing (16px input avoids iOS Safari auto-zoom) */}
                <div>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-2 flex-1 min-w-0 min-h-[44px] bg-slate-900 border border-white/12 focus-within:border-sky-400 rounded-xl px-3">
                      <User className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
                      <input
                        type="text"
                        maxLength={20}
                        value={pilotName}
                        onChange={(e) => onChangePilotName(e.target.value)}
                        placeholder="Ton prénom"
                        aria-label="Prénom du pilote pour le classement"
                        className="w-full bg-transparent text-[16px] font-semibold text-white placeholder:text-slate-500 focus:outline-none"
                      />
                    </div>

                    {clubSignedIn ? (
                      <div className="shrink-0 min-h-[44px] px-3 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-xs font-bold text-emerald-200 flex items-center gap-1.5 whitespace-nowrap">
                        <CheckCircle2
                          className="w-4 h-4 text-emerald-300 shrink-0"
                          aria-hidden="true"
                        />
                        Publi. auto
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={onSignInGoogle}
                        disabled={clubAuthBusy}
                        className="shrink-0 min-h-[44px] px-3.5 rounded-xl bg-white text-slate-950 text-xs font-bold flex items-center gap-1.5 active:scale-[0.97] transition-transform cursor-pointer disabled:opacity-60 whitespace-nowrap"
                      >
                        <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
                        {clubAuthBusy ? 'Connexion…' : 'Google'}
                      </button>
                    )}
                  </div>
                  {clubAuthError && (
                    <p className="text-xs text-rose-300 font-medium mt-1.5 px-1">
                      {clubAuthError}
                    </p>
                  )}
                </div>

                {/* Course Selector — Clear 2-column grid with generous 54px touch targets */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Choisir un parcours
                    </h2>
                    {courseMode !== 'free' && (
                      <button
                        type="button"
                        onClick={onToggleChronoEnabled}
                        className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold flex items-center gap-1.5 active:scale-[0.97] transition-colors cursor-pointer ${
                          chronoEnabled
                            ? 'bg-amber-400/18 text-amber-200 border border-amber-400/45'
                            : 'bg-slate-900 text-slate-300 border border-white/10'
                        }`}
                      >
                        <Timer className="w-3.5 h-3.5" aria-hidden="true" />
                        {chronoEnabled ? `Chrono · ${chronoLaps}T` : 'Libre'}
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {ALL_MOBILE_COURSES.map((opt) => {
                      const active = courseMode === opt.id;
                      const isFullWidth = opt.id === 'free';
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onSelectCourseMode(opt.id)}
                          className={`min-h-[56px] px-3.5 py-2.5 rounded-2xl border text-left transition-colors active:scale-[0.98] cursor-pointer flex flex-col justify-center ${
                            isFullWidth ? 'col-span-2' : ''
                          } ${
                            active
                              ? 'bg-sky-500/20 border-sky-400 text-white'
                              : 'bg-slate-900/90 border-white/10 text-slate-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[14px] font-bold leading-snug">{opt.label}</span>
                            {active && (
                              <Check className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                            )}
                          </div>
                          <span className="text-xs text-slate-400 mt-0.5 leading-tight">
                            {opt.hint}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Generous 44px Lap Count Buttons when Chrono is active */}
                  {courseMode !== 'free' && chronoEnabled && (
                    <div className="flex items-center justify-between gap-3 pt-1">
                      <span className="text-xs font-semibold text-slate-300">Nombre de tours</span>
                      <div className="flex items-center gap-1.5">
                        {[1, 2, 3, 5].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => onChangeChronoLaps(n)}
                            className={`min-w-[44px] min-h-[44px] rounded-xl text-sm font-bold border active:scale-[0.96] transition-colors cursor-pointer ${
                              chronoLaps === n
                                ? 'bg-amber-400 text-slate-950 border-amber-300'
                                : 'bg-slate-900 text-slate-200 border-white/10'
                            }`}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Club & Challenges Section — Clean tappable list + 3 concise quick actions */}
                <div className="pt-4 border-t border-white/8 space-y-2.5">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Défis &amp; Club
                  </h2>

                  {/* Daily Challenge Prominent Row */}
                  <button
                    type="button"
                    onClick={onStartDailyChallenge}
                    className="w-full min-h-[60px] px-3.5 py-3 rounded-2xl bg-amber-400/12 border border-amber-400/35 flex items-center justify-between gap-3 text-left active:scale-[0.98] transition-transform cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-9 h-9 rounded-xl bg-amber-400/20 text-amber-300 flex items-center justify-center shrink-0">
                        <Calendar className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white leading-tight truncate">
                          Défi du Jour · {dailyChallenge.courseLabel}
                        </div>
                        <div className="text-xs text-amber-200/90 mt-0.5 truncate">
                          {dailyChallenge.laps} {dailyChallenge.laps > 1 ? 'tours' : 'tour'} · Or ≤{' '}
                          {formatChrono(dailyChallenge.goldSec)}
                        </div>
                      </div>
                    </div>
                    <span className="shrink-0 px-3 py-1.5 rounded-xl bg-amber-400 text-slate-950 font-display font-bold text-xs">
                      Go
                    </span>
                  </button>

                  {/* 3 Clean Action Tiles: Speed 30s · Classement · Multijoueur */}
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={onStartSpeedRun30}
                      className="min-h-[64px] px-1.5 py-2.5 rounded-2xl bg-slate-900/90 border border-white/10 flex flex-col items-center justify-center gap-1.5 text-center active:scale-[0.97] transition-transform cursor-pointer"
                    >
                      <Zap className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                      <span className="text-[11px] sm:text-xs font-bold text-slate-100 leading-tight whitespace-nowrap">
                        Vitesse 30s
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={onOpenLeaderboard}
                      className="min-h-[64px] px-1.5 py-2.5 rounded-2xl bg-slate-900/90 border border-white/10 flex flex-col items-center justify-center gap-1.5 text-center active:scale-[0.97] transition-transform cursor-pointer"
                    >
                      <Trophy className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                      <span className="text-[11px] sm:text-xs font-bold text-slate-100 leading-tight whitespace-nowrap">
                        Classement
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={onOpenMultiplayerRace}
                      className="min-h-[64px] px-1.5 py-2.5 rounded-2xl bg-emerald-500/12 border border-emerald-400/35 flex flex-col items-center justify-center gap-1.5 text-center active:scale-[0.97] transition-transform cursor-pointer"
                    >
                      <Users className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
                      <span className="text-[11px] sm:text-xs font-bold text-emerald-100 leading-tight whitespace-nowrap">
                        Multijoueur
                      </span>
                    </button>
                  </div>
                </div>

                {/* One-Tap Active Config Summary Row -> jumps directly to Réglages */}
                <button
                  type="button"
                  onClick={() => handleSelectMobileTab('settings')}
                  className="w-full min-h-[52px] px-3.5 py-2.5 rounded-2xl bg-slate-900/65 border border-white/8 flex items-center justify-between gap-2 text-left active:scale-[0.99] transition-transform cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-slate-400">
                      Réglages actifs
                    </div>
                    <div className="text-xs font-bold text-slate-100 truncate mt-0.5">
                      {MOBILE_CONTROL_LABELS[mobileControlMode]} · {activeSail?.shortLabel ?? '4.5'}{' '}
                      m² · {assistSheet ? 'Voile auto' : 'Voile manuelle'}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                </button>
              </div>
            )}

            {/* ==================== TAB 2 : RÉGLAGES ==================== */}
            {mobileTab === 'settings' && (
              <div className="space-y-6">
                {/* 1. Pilotage smartphone */}
                <div className="space-y-3">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Gauge className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                    Pilotage smartphone
                  </h2>

                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'touch', title: 'Tactile', desc: 'Par défaut' },
                        { id: 'gyro_steer', title: 'Gyro + Pouce', desc: 'Option gyro' },
                        { id: 'gyro_full', title: 'Gyro complet', desc: 'Option gyro' },
                      ] as Array<{ id: MobileControlMode; title: string; desc: string }>
                    ).map((opt) => {
                      const active = mobileControlMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangeMobileControlMode(opt.id)}
                          className={`min-h-[58px] px-2.5 py-2 rounded-2xl border text-left transition-colors active:scale-[0.98] cursor-pointer ${
                            active
                              ? 'bg-sky-500/20 border-sky-400 text-white'
                              : 'bg-slate-900/90 border-white/10 text-slate-200'
                          }`}
                        >
                          <div className="text-xs font-bold leading-tight">{opt.title}</div>
                          <div className="text-[11px] text-slate-400 mt-0.5 leading-tight">
                            {opt.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Style */}
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'debutant', label: 'Débutant', hint: 'Stable' },
                        { id: 'normal', label: 'Équilibré', hint: 'Ludic' },
                        { id: 'sport', label: 'Sport', hint: 'Vif & réel' },
                      ] as Array<{ id: RideStylePreset; label: string; hint: string }>
                    ).map((opt) => {
                      const active = rideStyle === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangeRideStyle(opt.id)}
                          className={`min-h-[50px] px-2 py-2 rounded-2xl border text-center transition-colors active:scale-[0.98] cursor-pointer ${
                            active
                              ? 'bg-sky-400 text-slate-950 border-sky-300'
                              : 'bg-slate-900/90 border-white/10 text-slate-200'
                          }`}
                        >
                          <div className="text-xs font-bold leading-tight">{opt.label}</div>
                          <div
                            className={`text-[11px] mt-0.5 ${
                              active ? 'text-slate-900' : 'text-slate-400'
                            }`}
                          >
                            {opt.hint}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Voile assistée toggle row */}
                  <button
                    type="button"
                    onClick={onToggleAssistSheet}
                    className={`w-full min-h-[52px] px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-3 active:scale-[0.99] transition-colors cursor-pointer ${
                      assistSheet
                        ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-100'
                        : 'bg-slate-900/90 border-white/10 text-slate-200'
                    }`}
                  >
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      <Sparkles className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
                      Voile assistée
                    </span>
                    <span className="text-xs font-bold">
                      {assistSheet ? 'Auto' : 'Manuelle'}
                    </span>
                  </button>

                  {/* Camera */}
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                      <Camera className="w-4 h-4 text-slate-400" aria-hidden="true" />
                      Caméra
                    </span>
                    <div className="grid grid-cols-3 gap-1 bg-slate-900 border border-white/10 rounded-xl p-1 flex-1 max-w-[240px]">
                      {(
                        [
                          { id: 'haute', label: 'Suivi' },
                          { id: 'pilote', label: 'Pilote' },
                          { id: 'dessus', label: 'Haut' },
                        ] as Array<{ id: StartCameraChoice; label: string }>
                      ).map((cam) => (
                        <button
                          key={cam.id}
                          type="button"
                          onClick={() => onChangeStartCamera(cam.id)}
                          className={`min-h-[38px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                            startCamera === cam.id
                              ? 'bg-sky-400 text-slate-950'
                              : 'text-slate-300'
                          }`}
                        >
                          {cam.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 2. Plage & Vent */}
                <div className="pt-5 border-t border-white/8 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                      Plage &amp; Vent
                    </h2>
                    <button
                      type="button"
                      onClick={onRefreshWeather}
                      disabled={loadingWeather}
                      className="min-h-[36px] px-2.5 rounded-lg text-xs font-semibold text-sky-300 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${loadingWeather ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      {loadingWeather ? 'Météo…' : 'Actualiser'}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {FRENCH_SPOTS.map((spot) => {
                      const w = weatherMap[spot.id];
                      const active = spot.id === activeSpotId;
                      const windKts = w?.windKts ?? spot.fallbackWindKts;
                      return (
                        <button
                          key={spot.id}
                          type="button"
                          onClick={() => onSelectSpot(spot.id)}
                          className={`min-h-[58px] text-left px-3 py-2.5 rounded-2xl border transition-colors active:scale-[0.98] cursor-pointer ${
                            active
                              ? 'bg-sky-500/20 border-sky-400 text-white'
                              : 'bg-slate-900/90 border-white/10 text-slate-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[13px] font-bold truncate">{spot.name}</span>
                            <span
                              className="font-mono-tabular text-xs font-bold shrink-0"
                              style={{ color: getWindSpeedHex(windKts) }}
                            >
                              {Math.round(windKts)} nds
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-slate-400 mt-0.5">
                            <span className="truncate">{spot.region}</span>
                            <span className="shrink-0 ml-1">
                              {formatCompassCardinal(w?.windFromDeg ?? spot.fallbackWindFromDeg)}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Quick Wind Strength Presets */}
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        {
                          id: 'live',
                          label: 'Vent réel',
                          hint: `${Math.round(activeWeather?.windKts ?? 14)} nds`,
                        },
                        { id: 'ecole_14', label: 'École', hint: '14 nds' },
                        { id: 'sport_22', label: 'Soutenu', hint: '22 nds' },
                      ] as Array<{ id: WindChoicePreset; label: string; hint: string }>
                    ).map((opt) => {
                      const active = windChoice === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangeWindChoice(opt.id)}
                          className={`min-h-[50px] px-2 py-2 rounded-2xl border text-center transition-colors active:scale-[0.98] cursor-pointer ${
                            active
                              ? 'bg-sky-400 text-slate-950 border-sky-300'
                              : 'bg-slate-900/90 border-white/10 text-slate-200'
                          }`}
                        >
                          <div className="text-xs font-bold leading-tight">{opt.label}</div>
                          <div
                            className={`text-[11px] mt-0.5 ${
                              active ? 'text-slate-900' : 'text-slate-400'
                            }`}
                          >
                            {opt.hint}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Voile & Sable */}
                <div className="pt-5 border-t border-white/8 space-y-4">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                        <Wind className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                        Surface de voile
                      </h2>
                      <span className="text-xs text-slate-400">
                        Vent{' '}
                        <strong className="text-white font-mono-tabular">
                          {Math.round(effectiveWindKts)} nds
                        </strong>
                      </span>
                    </div>

                    <div className="grid grid-cols-4 gap-2">
                      {SAIL_SIZE_LIST.map((sail) => {
                        const active = customization.sailSizeId === sail.id;
                        const ideal = recommendedSail === sail.id;
                        return (
                          <button
                            key={sail.id}
                            type="button"
                            onClick={() => onChangeSailSize(sail.id)}
                            className={`min-h-[56px] px-1.5 py-2 rounded-2xl border text-center transition-colors active:scale-[0.97] cursor-pointer ${
                              active
                                ? 'bg-sky-400 text-slate-950 border-sky-300'
                                : 'bg-slate-900/90 border-white/10 text-slate-200'
                            }`}
                          >
                            <div className="font-display text-sm font-bold leading-none">
                              {sail.shortLabel} m²
                            </div>
                            <div
                              className={`text-[10px] font-semibold mt-1 ${
                                active
                                  ? 'text-slate-900'
                                  : ideal
                                    ? 'text-emerald-300'
                                    : 'text-slate-400'
                              }`}
                            >
                              {ideal ? 'Idéale' : `${sail.recommendedWindMinKts}+ nds`}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                        <Waves className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                        Sable
                      </h2>
                      <button
                        type="button"
                        onClick={onToggleAutoSand}
                        className={`min-h-[34px] px-2 text-xs font-semibold cursor-pointer ${
                          autoSandBySpot ? 'text-emerald-300' : 'text-slate-400'
                        }`}
                      >
                        {autoSandBySpot ? 'Auto selon spot' : 'Manuel'}
                      </button>
                    </div>

                    <div className="grid grid-cols-4 gap-2">
                      {SAND_TYPE_LIST.map((sand) => {
                        const active = sandType === sand.id;
                        return (
                          <button
                            key={sand.id}
                            type="button"
                            onClick={() => onSelectSand(sand.id)}
                            className={`min-h-[44px] px-2 rounded-xl border text-xs font-bold transition-colors active:scale-[0.97] cursor-pointer ${
                              active
                                ? 'bg-amber-400/20 border-amber-300 text-white'
                                : 'bg-slate-900/90 border-white/10 text-slate-300'
                            }`}
                          >
                            {sand.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* 4. Calibration Gyroscope (optionnel, en bas de page) */}
                <div className="pt-5 border-t border-white/8 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <Crosshair className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                      Calibration gyroscope (optionnel)
                    </h2>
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

                  {/* Compact Live Steering Test Bar */}
                  <div className="rounded-2xl bg-slate-900/90 border border-white/10 p-3.5 space-y-3">
                    {gyroStatus !== 'active' ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (mobileControlMode === 'touch') {
                            onChangeMobileControlMode('gyro_steer');
                          }
                          onActivateGyro();
                        }}
                        className="w-full min-h-[44px] px-3 rounded-xl bg-sky-500/20 border border-sky-400/45 text-sky-100 text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform cursor-pointer"
                      >
                        <Smartphone className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                        Activer &amp; tester le gyroscope
                      </button>
                    ) : (
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between text-[11px] font-bold">
                          <span className="text-slate-400">← Gauche</span>
                          <span className="font-mono-tabular text-white">
                            {Math.round(gyroSteer * 100)}%
                          </span>
                          <span className="text-slate-400">Droite →</span>
                        </div>
                        <div className="relative h-3 rounded-full bg-slate-950 border border-white/10 overflow-hidden">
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
                            className={`min-h-[42px] px-2.5 rounded-xl border text-xs font-bold active:scale-[0.98] transition-colors cursor-pointer ${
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
                            className="min-h-[42px] px-2.5 rounded-xl bg-slate-950 border border-white/10 text-slate-200 text-xs font-semibold active:scale-[0.98] transition-transform cursor-pointer"
                          >
                            Horizontale 0°
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Sensitivity + Invert Steer */}
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-xs font-semibold text-slate-300">Sensibilité</span>
                      <div className="grid grid-cols-3 gap-1 bg-slate-950 border border-white/10 rounded-xl p-1 flex-1 max-w-[220px]">
                        {(['doux', 'precis', 'vif'] as GyroSensitivityPreset[]).map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => onChangeGyroSensitivity(preset)}
                            className={`min-h-[36px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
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
                      className={`w-full min-h-[42px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-between cursor-pointer ${
                        gyroInvertSteer
                          ? 'bg-amber-400/18 border-amber-400/45 text-amber-100'
                          : 'bg-slate-950 border-white/10 text-slate-300'
                      }`}
                    >
                      <span>Sens gauche / droite</span>
                      <span className="font-bold">{gyroInvertSteer ? 'Inversé' : 'Normal'}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ==================== TAB 3 : MON CHAR (Live 3D Preview Sheet) ==================== */}
            {mobileTab === 'yacht' && (
              <div className="space-y-5">
                {/* Hull Color Swatches — Generous 40px touch circles */}
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5">
                    Siège &amp; garde-boue
                  </div>
                  <div className="flex items-center justify-between gap-2">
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
                          className={`w-10 h-10 rounded-full border-2 flex items-center justify-center transition-transform active:scale-95 cursor-pointer ${
                            selected ? 'border-sky-300 scale-110' : 'border-white/25'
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

                {/* Sail Number Input (16px font avoids iOS auto-zoom) */}
                <div className="flex items-center justify-between gap-3">
                  <label
                    htmlFor="mobile-sail-num"
                    className="text-xs font-bold uppercase tracking-wider text-slate-400"
                  >
                    N° de voile
                  </label>
                  <input
                    id="mobile-sail-num"
                    type="text"
                    maxLength={9}
                    value={customization.sailNumber}
                    onChange={(e) => onChangeSailNumber(e.target.value.toUpperCase())}
                    placeholder="CVBM 29"
                    className="w-36 min-h-[44px] px-3 rounded-xl bg-slate-900 border border-white/15 focus:border-sky-400 focus:outline-none font-display text-[16px] font-bold tracking-wider text-white uppercase text-center"
                  />
                </div>

                {/* Sail Color Themes — Spacious 2-col grid */}
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Couleurs de voile
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {SAIL_COLOR_THEMES.map((theme) => {
                      const selected = customization.sailThemeId === theme.id;
                      return (
                        <button
                          key={theme.id}
                          type="button"
                          onClick={() =>
                            onChangeSailTheme(theme.id, theme.primaryHex, theme.accentHex)
                          }
                          className={`min-h-[48px] px-3 py-2 rounded-2xl border flex items-center gap-2.5 transition-colors active:scale-[0.98] cursor-pointer ${
                            selected
                              ? 'bg-sky-500/20 border-sky-400 text-white'
                              : 'bg-slate-900/90 border-white/10 text-slate-200'
                          }`}
                        >
                          <span className="flex w-6 h-6 rounded-lg overflow-hidden border border-white/20 shrink-0">
                            <span
                              className="w-1/2 h-full"
                              style={{ backgroundColor: theme.primaryHex }}
                            />
                            <span
                              className="w-1/2 h-full"
                              style={{ backgroundColor: theme.accentHex }}
                            />
                          </span>
                          <span className="text-xs font-bold truncate">{theme.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Single Slim Sticky Bottom CTA — Always in the Natural Thumb Zone */}
          <div
            className={`shrink-0 px-4 border-t border-white/10 bg-[#080e18] ${
              isShortLandscape ? 'pt-2' : 'pt-2.5'
            }`}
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
              <span className="truncate">Rouler · {activeCourseLabel}</span>
            </button>
          </div>
        </section>
      </div>
    );
  }

  // =========================================================================
  // DESKTOP / PC VERSION — Left Docked Panel over Live 3D Orbiting Yacht
  // =========================================================================
  return (
    <div
      className="fixed inset-0 z-30 pointer-events-none flex items-stretch p-2.5 sm:p-5"
      style={{
        paddingTop: 'max(0.625rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.625rem, env(safe-area-inset-bottom))',
      }}
    >
      {/* Left Docked Virtual-Regatta Launch & Configuration Panel (Live 3D CVBM Yacht orbits cleanly on the right) */}
      <section
        aria-label="Accueil et préparation de sortie"
        className="w-full max-w-[476px] h-full min-h-0 flex flex-col bg-[#0b121e]/94 border border-white/14 rounded-2xl text-slate-100 shadow-2xl pointer-events-auto overflow-hidden"
      >
        {/* Official Brand Banner — Char à Voile du Bout du Monde */}
        <div className="shrink-0 bg-white border-b border-amber-400/40">
          <div className="px-4 py-2.5 flex items-center justify-center">
            <ClubLogo variant="banner" size={62} />
          </div>
          <div className="bg-[#0b121e] px-4 py-2 flex items-center justify-between gap-2 border-t border-white/10">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-300">
              <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Plage de Lestrevet · Finistère 29
            </div>
            <span className="text-[10px] font-semibold text-amber-300">
              Simulateur Seagull Ludic
            </span>
          </div>

          {/* 3-Version Mode Switcher: PC | Mobile | Découverte (Novices) */}
          <div className="bg-[#080e18] px-4 py-2 border-t border-white/10 flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-300 shrink-0">Version :</span>
            <div className="grid grid-cols-3 gap-1 bg-slate-900 p-1 rounded-xl border border-white/10 flex-1 max-w-[330px]">
              <button
                type="button"
                onClick={() => onChangeUiMode('pc')}
                className="py-1.5 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer bg-sky-400 text-slate-950 whitespace-nowrap"
              >
                <Monitor className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                PC
              </button>
              <button
                type="button"
                onClick={() => onChangeUiMode('mobile')}
                className="py-1.5 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer text-slate-300 hover:text-white whitespace-nowrap"
              >
                <Smartphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                Mobile
              </button>
              <button
                type="button"
                onClick={() => onChangeUiMode('novice')}
                className="py-1.5 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer text-emerald-300 hover:text-white hover:bg-emerald-500/15 whitespace-nowrap"
              >
                <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                École
              </button>
            </div>
          </div>
        </div>

        {/* Rich Riding Options — Scrollable Choice Area (HUD stays ultra-clean once driving!) */}
        <div
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-5 py-3.5 space-y-4"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          {/* Compact 1-Line Pilot Name & Automatic Club Publishing Bar */}
          <div className="rounded-xl bg-slate-900/90 border border-white/12 p-2.5 space-y-2">
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 flex-1 min-w-0 bg-slate-950/90 border border-white/12 rounded-lg px-2.5 py-1.5">
                <User className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-hidden="true" />
                <input
                  type="text"
                  maxLength={20}
                  value={pilotName}
                  onChange={(e) => onChangePilotName(e.target.value)}
                  placeholder="Ton prénom"
                  aria-label="Prénom du pilote pour le classement"
                  className="w-full bg-transparent text-xs font-bold text-white placeholder:text-slate-500 focus:outline-none"
                />
              </div>

              {clubSignedIn ? (
                <div className="shrink-0 px-2.5 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/45 text-[11px] font-bold text-emerald-200 flex items-center gap-1.5 whitespace-nowrap">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
                  Publi. auto ON
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onSignInGoogle}
                  disabled={clubAuthBusy}
                  className="shrink-0 min-h-[34px] px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-950 text-[11px] font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  {clubAuthBusy ? 'Connexion…' : 'Publier auto (Google)'}
                </button>
              )}
            </div>
            {clubAuthError && (
              <div className="text-[11px] text-rose-300 font-medium px-0.5">{clubAuthError}</div>
            )}
          </div>

          {/* Incoming Direct Friend Challenge Banner (?defi=...) */}
          {incomingChallenge && (
            <div className="rounded-2xl bg-gradient-to-br from-emerald-500/22 via-sky-500/14 to-slate-900 border border-emerald-400/55 p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[10px] font-extrabold uppercase tracking-wide text-emerald-300">
                    Défi reçu · {incomingChallenge.challengerName}
                  </div>
                  <div className="font-display text-sm font-extrabold text-white mt-0.5">
                    {incomingChallenge.kind === 'speed30'
                      ? incomingChallenge.targetSpeedKmh
                        ? `Battre ${incomingChallenge.targetSpeedKmh.toFixed(1)} km/h en 30s`
                        : 'Chasse à la Vitesse 30s'
                      : incomingChallenge.targetTimeSec
                        ? `Battre ${formatChrono(incomingChallenge.targetTimeSec)} (${incomingChallenge.laps}T)`
                        : `Parcours Chrono (${incomingChallenge.laps}T)`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onAcceptIncomingChallenge}
                  className="shrink-0 min-h-[38px] px-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display font-bold text-xs flex items-center gap-1 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-slate-950" aria-hidden="true" />
                  Relever
                </button>
              </div>
            </div>
          )}

          {/* Club Challenges Strip: Défi du Jour + Chasse à la Vitesse 30s + Classement */}
          <div className="rounded-2xl bg-gradient-to-br from-amber-500/16 via-slate-900 to-slate-900 border border-amber-400/35 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-extrabold uppercase tracking-wide text-amber-300 flex items-center gap-1">
                  <Calendar className="w-3 h-3 shrink-0" aria-hidden="true" />
                  Défi du Jour · Club CVBM
                </div>
                <div className="text-xs font-bold text-white truncate mt-0.5">
                  {dailyChallenge.courseLabel} · {dailyChallenge.laps}{' '}
                  {dailyChallenge.laps > 1 ? 'tours' : 'tour'} (Or ≤{' '}
                  {formatChrono(dailyChallenge.goldSec)})
                </div>
              </div>
              <button
                type="button"
                onClick={onStartDailyChallenge}
                className="shrink-0 min-h-[36px] px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-[11px] flex items-center gap-1 cursor-pointer"
              >
                <Play className="w-3 h-3 fill-slate-950" aria-hidden="true" />
                Go !
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={onStartSpeedRun30}
                className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-sky-500/18 hover:bg-sky-500/28 border border-sky-400/40 text-sky-200 text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Zap className="w-3.5 h-3.5 text-sky-300 shrink-0" aria-hidden="true" />
                Vitesse 30s
              </button>
              <button
                type="button"
                onClick={onOpenLeaderboard}
                className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-white/12 text-amber-200 text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Trophy className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                Classement Club
              </button>
            </div>
          </div>

          {/* 1. Spot / Plage & Vent de départ */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <h2 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-hidden="true" />
                1. Plage &amp; Vent
              </h2>
              <button
                type="button"
                onClick={onRefreshWeather}
                disabled={loadingWeather}
                className="text-[11px] font-medium text-sky-300 hover:text-sky-200 flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3 h-3 ${loadingWeather ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                {loadingWeather ? 'Météo...' : 'Vent réel'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {FRENCH_SPOTS.map((spot) => {
                const w = weatherMap[spot.id];
                const active = spot.id === activeSpotId;
                const windHex = getWindSpeedHex(w?.windKts ?? spot.fallbackWindKts);
                return (
                  <button
                    key={spot.id}
                    type="button"
                    onClick={() => onSelectSpot(spot.id)}
                    className={`text-left px-2.5 py-2 rounded-xl border transition-colors cursor-pointer ${
                      active
                        ? 'bg-sky-500/18 border-sky-400 text-white'
                        : 'bg-slate-900/80 border-white/8 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold truncate">{spot.name}</span>
                      <span
                        className="font-mono-tabular text-[11px] font-bold shrink-0"
                        style={{ color: windHex }}
                      >
                        {Math.round(w?.windKts ?? spot.fallbackWindKts)} nds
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

            {/* Quick Wind Strength Override */}
            <div className="mt-2.5 grid grid-cols-3 gap-1.5">
              {(
                [
                  {
                    id: 'live',
                    label: 'Vent réel',
                    hint: `${Math.round(activeWeather?.windKts ?? 14)} nds`,
                  },
                  { id: 'ecole_14', label: 'Brise école', hint: '14 nds idéal' },
                  { id: 'sport_22', label: 'Vent soutenu', hint: '22 nds sport' },
                ] as Array<{ id: WindChoicePreset; label: string; hint: string }>
              ).map((opt) => {
                const active = windChoice === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeWindChoice(opt.id)}
                    className={`py-1.5 px-2 rounded-xl border text-center transition-colors cursor-pointer ${
                      active
                        ? 'bg-sky-400 text-slate-950 border-sky-300'
                        : 'bg-slate-900/80 border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <div className="text-[11px] font-bold leading-tight">{opt.label}</div>
                    <div
                      className={`text-[10px] ${active ? 'text-slate-900' : 'text-slate-400'}`}
                    >
                      {opt.hint}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Parcours & Prise en main (2 bouées, 3 bouées, Libre, Grands circuits) */}
          <div className="pt-3 border-t border-white/8 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <Flag className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                2. Parcours &amp; Prise en main
              </h2>
              {courseMode !== 'free' && (
                <button
                  type="button"
                  onClick={onToggleChronoEnabled}
                  className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                    chronoEnabled
                      ? 'bg-amber-400/20 border-amber-400/50 text-amber-200'
                      : 'bg-slate-900 border-white/10 text-slate-300'
                  }`}
                >
                  <Timer className="w-3 h-3" aria-hidden="true" />
                  {chronoEnabled ? `Chrono (${chronoLaps}T)` : 'Entraînement libre'}
                </button>
              )}
            </div>

            {/* Beginner & Discovery Test Courses */}
            <div className="grid grid-cols-3 gap-1.5">
              {TEST_COURSE_OPTIONS.map((opt) => {
                const active = courseMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSelectCourseMode(opt.id)}
                    className={`py-2 px-2 rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-500/22 border-emerald-400 text-white'
                        : 'bg-slate-900/80 border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <div className="text-[11px] font-bold leading-tight">{opt.label}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">{opt.hint}</div>
                  </button>
                );
              })}
            </div>

            {/* Full Regatta Courses */}
            <div className="grid grid-cols-2 gap-1.5">
              {RACE_COURSE_OPTIONS.map((opt) => {
                const active = courseMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSelectCourseMode(opt.id)}
                    className={`py-2 px-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-sky-500/20 border-sky-400 text-white'
                        : 'bg-slate-900/80 border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <div className="text-[11px] font-bold leading-tight">{opt.label}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">{opt.hint}</div>
                  </button>
                );
              })}
            </div>

            {/* Lap count selector when Chrono is enabled on a buoy course */}
            {courseMode !== 'free' && chronoEnabled && (
              <div className="flex items-center justify-between gap-2 bg-slate-900/80 border border-white/10 rounded-xl px-3 py-1.5">
                <span className="text-[11px] font-semibold text-slate-300">Tours chrono :</span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => onChangeChronoLaps(n)}
                      className={`w-8 h-7 rounded-lg text-xs font-bold border cursor-pointer ${
                        chronoLaps === n
                          ? 'bg-amber-400 text-slate-950 border-amber-300'
                          : 'bg-slate-950 text-slate-300 border-white/10'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 3. Pilotage & Sensations (Épuré une fois lancé !) */}
          <div className="pt-3 border-t border-white/8 space-y-2.5">
            <h2 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <Gauge className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-hidden="true" />
              3. Options de pilotage
            </h2>

            {/* Style / Difficulty & Stability */}
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'debutant', label: 'Débutant', hint: 'Doux & stable' },
                  { id: 'normal', label: 'Équilibré', hint: 'Feeling Ludic' },
                  { id: 'sport', label: 'Sport / Réel', hint: 'Vif & gîte réelle' },
                ] as Array<{ id: RideStylePreset; label: string; hint: string }>
              ).map((opt) => {
                const active = rideStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeRideStyle(opt.id)}
                    className={`py-2 px-2 rounded-xl border text-center transition-colors cursor-pointer ${
                      active
                        ? 'bg-sky-400/20 border-sky-400 text-white'
                        : 'bg-slate-900/80 border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <div className="text-[11px] font-bold leading-tight">{opt.label}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">{opt.hint}</div>
                  </button>
                );
              })}
            </div>

            {/* Voile assistée + Caméra de départ */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onToggleAssistSheet}
                className={`min-h-[42px] px-3 py-2 rounded-xl border flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  assistSheet
                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-100'
                    : 'bg-slate-900/80 border-white/10 text-slate-300'
                }`}
              >
                <span className="flex items-center gap-1.5 text-[11px] font-semibold">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
                  Voile assistée
                </span>
                <span className="text-[11px] font-bold">
                  {assistSheet ? 'Auto' : 'Manuelle'}
                </span>
              </button>

              <div className="flex items-center gap-1 bg-slate-900/80 border border-white/10 rounded-xl p-1">
                <Camera className="w-3.5 h-3.5 text-slate-400 ml-1.5 shrink-0" aria-hidden="true" />
                {(
                  [
                    { id: 'haute', label: 'Suivi' },
                    { id: 'pilote', label: 'Pilote' },
                    { id: 'dessus', label: 'Haut' },
                  ] as Array<{ id: StartCameraChoice; label: string }>
                ).map((cam) => (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => onChangeStartCamera(cam.id)}
                    className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold transition-colors cursor-pointer ${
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
          </div>

          {/* 4. Surface de voile & Sable de la plage */}
          <div className="pt-3 border-t border-white/8 space-y-3">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <h2 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                  <Wind className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                  4. Surface de voile
                </h2>
                <span className="text-[11px] text-slate-400">
                  Vent choisi :{' '}
                  <strong className="text-white font-mono-tabular">
                    {Math.round(effectiveWindKts)} nds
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
                        {ideal ? 'Conseillée' : `${sail.recommendedWindMinKts}+ nds`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                  <Waves className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                  Sable de la plage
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
          </div>

          {/* 5. Personnaliser son Char Ludic CVBM */}
          <div className="pt-3 border-t border-white/8 space-y-3">
            <h2 className="text-xs font-semibold text-slate-200">
              5. Personnaliser mon Ludic (Seagull)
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
        </div>

        {/* Sticky Primary Actions */}
        <div className="px-5 py-3.5 border-t border-white/10 bg-[#080e18]/94 shrink-0 space-y-2">
          <button
            type="button"
            onClick={onStartSailing}
            className="w-full min-h-[48px] py-3 px-4 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-display font-bold text-sm tracking-wide flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4 fill-slate-950" aria-hidden="true" />
            Prendre le départ (Version PC)
          </button>
          <button
            type="button"
            onClick={onOpenMultiplayerRace}
            className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-200 font-display font-bold text-xs tracking-wide flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Users className="w-4 h-4 text-emerald-300" aria-hidden="true" />
            Mode Course Multijoueur (Créer / Rejoindre)
          </button>
        </div>
      </section>
    </div>
  );
};
