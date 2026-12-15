import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Flag,
  Home,
  Monitor,
  MoreHorizontal,
  Music,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Smartphone,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import type { AppUiMode } from '../sim/mobileMotion';
import {
  NOVICE_DEMO_STEPS,
  NOVICE_GUST_STAGES,
  NOVICE_PARKING_STAGES,
  NOVICE_PRACTICE_STAGES,
  type NoviceActivityId,
  type NoviceGustStageId,
  type NoviceParkingStageId,
  type NovicePracticeStageId,
} from '../sim/noviceDemo';
import type { SimTelemetry } from '../sim/types';
import { useViewportLayout } from '../sim/useViewportLayout';
import { ClubLogo } from './ClubLogo';

export type NovicePhase = 'intro' | 'demo' | 'practice';

interface NoviceExperienceProps {
  phase: NovicePhase;
  activity: NoviceActivityId;
  telemetry: SimTelemetry | null;
  demoStepIndex: number;
  demoPaused: boolean;
  demoAutopilotSteer: number;
  demoAutopilotSheet: number;
  voiceMuted: boolean;
  practiceStage: NovicePracticeStageId;
  gustStage: NoviceGustStageId;
  parkingStage: NoviceParkingStageId;
  parkingDistM: number;
  parkingFeedback: 'none' | 'short' | 'overshot';
  showSailVectors: boolean;
  spotifyActive: boolean;
  onStartDemo: () => void;
  onStartPractice: (activity?: NoviceActivityId) => void;
  onJumpDemoStep: (index: number) => void;
  onToggleDemoPause: () => void;
  onToggleVoiceMuted: () => void;
  onToggleSailVectors: () => void;
  onOpenSpotify: () => void;
  onResetPractice: () => void;
  onTouchSteer: (steer: number | null) => void;
  onSheetChange: (trim: number | null) => void;
  onSwitchUiMode: (mode: AppUiMode) => void;
  onOpenIntro: () => void;
}

export const NoviceExperience: React.FC<NoviceExperienceProps> = ({
  phase,
  activity,
  telemetry,
  demoStepIndex,
  demoPaused,
  demoAutopilotSteer,
  demoAutopilotSheet,
  voiceMuted,
  practiceStage,
  gustStage,
  parkingStage,
  parkingDistM,
  parkingFeedback,
  showSailVectors,
  spotifyActive,
  onStartDemo,
  onStartPractice,
  onJumpDemoStep,
  onToggleDemoPause,
  onToggleVoiceMuted,
  onToggleSailVectors,
  onOpenSpotify,
  onResetPractice,
  onTouchSteer,
  onSheetChange,
  onSwitchUiMode,
  onOpenIntro,
}) => {
  const { isShortLandscape, isNarrowPortrait } = useViewportLayout();
  const [touchSteerVal, setTouchSteerVal] = useState<number | null>(null);
  const [touchSheetVal, setTouchSheetVal] = useState<number | null>(null);
  const [sheetDragging, setSheetDragging] = useState(false);
  const [dismissedVictory, setDismissedVictory] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);

  const steerTrackRef = useRef<HTMLDivElement | null>(null);
  const sheetTrackRef = useRef<HTMLDivElement | null>(null);
  const steerPointerIdRef = useRef<number | null>(null);
  const sheetPointerIdRef = useRef<number | null>(null);
  const sheetGrabOffsetPxRef = useRef<number>(0);
  const sheetReleaseTimerRef = useRef<number>(0);

  const currentStep = NOVICE_DEMO_STEPS[demoStepIndex] ?? NOVICE_DEMO_STEPS[0];
  const currentPracticeSpec = NOVICE_PRACTICE_STAGES[practiceStage];
  const currentGustSpec = NOVICE_GUST_STAGES[gustStage];
  const currentParkingSpec = NOVICE_PARKING_STAGES[parkingStage];
  const isLastDemoStep = demoStepIndex >= NOVICE_DEMO_STEPS.length - 1;

  const displaySteer =
    touchSteerVal !== null ? touchSteerVal : telemetry ? telemetry.steer : 0;
  const displaySheetTrim =
    touchSheetVal !== null ? touchSheetVal : telemetry ? telemetry.effectiveSheetTrim : 0.3;

  const updateSteerFromPointer = (clientX: number) => {
    const el = steerTrackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const norm = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const clamped = Math.max(-1, Math.min(1, norm));
    setTouchSteerVal(clamped);
    onTouchSteer(clamped);
  };

  const releaseSteer = (pointerId?: number) => {
    if (pointerId !== undefined && steerPointerIdRef.current !== pointerId) return;
    steerPointerIdRef.current = null;
    setTouchSteerVal(null);
    onTouchSteer(null);
  };

  const computeSheetFromClientY = (clientY: number, grabOffsetPx: number): number | null => {
    const el = sheetTrackRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const trackTop = rect.top + rect.height * 0.14;
    const trackSpan = Math.max(1, rect.height * 0.72);
    const norm = (clientY - grabOffsetPx - trackTop) / trackSpan;
    return Math.max(0, Math.min(1, norm));
  };

  const beginSheetDrag = (clientY: number) => {
    window.clearTimeout(sheetReleaseTimerRef.current);
    const el = sheetTrackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const trackTop = rect.top + rect.height * 0.14;
    const trackSpan = Math.max(1, rect.height * 0.72);
    const currentTrim =
      touchSheetVal !== null ? touchSheetVal : telemetry ? telemetry.effectiveSheetTrim : 0.3;
    const handleCenterY = trackTop + currentTrim * trackSpan;
    const diffPx = clientY - handleCenterY;
    const grabOffset = Math.abs(diffPx) <= 38 ? diffPx : 0;
    sheetGrabOffsetPxRef.current = grabOffset;
    setSheetDragging(true);
    const nextTrim = computeSheetFromClientY(clientY, grabOffset);
    if (nextTrim !== null) {
      setTouchSheetVal(nextTrim);
      onSheetChange(nextTrim);
    }
  };

  const updateSheetFromPointer = (clientY: number) => {
    const nextTrim = computeSheetFromClientY(clientY, sheetGrabOffsetPxRef.current);
    if (nextTrim === null) return;
    setTouchSheetVal(nextTrim);
    onSheetChange(nextTrim);
  };

  const releaseSheet = (pointerId?: number) => {
    if (pointerId !== undefined && sheetPointerIdRef.current !== pointerId) return;
    sheetPointerIdRef.current = null;
    sheetGrabOffsetPxRef.current = 0;
    setSheetDragging(false);
    onSheetChange(null);
    window.clearTimeout(sheetReleaseTimerRef.current);
    sheetReleaseTimerRef.current = window.setTimeout(() => {
      setTouchSheetVal(null);
    }, 180);
  };

  // =========================================================================
  // PHASE 1: INTRO DÉCOUVERTE (Ultra-simple landing card for complete novices)
  // =========================================================================
  if (phase === 'intro') {
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center bg-[#070d17]/78 pointer-events-auto overflow-y-auto"
        style={{
          paddingTop: isShortLandscape
            ? 'max(0.5rem, env(safe-area-inset-top))'
            : 'max(0.85rem, env(safe-area-inset-top))',
          paddingBottom: isShortLandscape
            ? 'max(0.5rem, env(safe-area-inset-bottom))'
            : 'max(0.85rem, env(safe-area-inset-bottom))',
          paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
          paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
        }}
      >
        <section
          aria-label="Version Découverte Char à Voile"
          className={`w-full rounded-3xl bg-[#0b1322] border border-white/14 text-slate-100 shadow-2xl overflow-hidden my-auto ${
            isShortLandscape ? 'max-w-3xl' : 'max-w-lg'
          }`}
        >
          {/* Top Brand + 3-Version Switcher */}
          <div
            className={`border-b border-white/10 flex flex-wrap items-center justify-between gap-2.5 ${
              isShortLandscape ? 'px-4 py-2.5' : 'px-4 sm:px-5 pt-4 pb-3.5'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <ClubLogo variant="mark" size={isShortLandscape ? 28 : 34} />
              <div className="min-w-0">
                <div className="font-display text-sm font-bold text-white leading-tight truncate">
                  Char à Voile du Bout du Monde
                </div>
                <div className="text-[11px] sm:text-xs text-slate-400 truncate">
                  Plage de Lestrevet · Version Découverte
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-white/10 shrink-0">
              <button
                type="button"
                onClick={() => onSwitchUiMode('novice')}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-400 text-slate-950 whitespace-nowrap cursor-pointer"
              >
                Découverte
              </button>
              <button
                type="button"
                onClick={() => onSwitchUiMode('mobile')}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-slate-300 hover:text-white flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <Smartphone className="w-3 h-3" aria-hidden="true" />
                Mobile
              </button>
              <button
                type="button"
                onClick={() => onSwitchUiMode('pc')}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-slate-300 hover:text-white flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <Monitor className="w-3 h-3" aria-hidden="true" />
                PC
              </button>
            </div>
          </div>

          {/* Core Novice Message — 2-column compact layout on phone landscape, airy single-column otherwise */}
          {isShortLandscape ? (
            <div className="p-4 grid grid-cols-[1.15fr_0.85fr] gap-4 items-center">
              <div className="space-y-2.5 min-w-0">
                <h1 className="font-display text-lg font-bold text-white leading-snug [text-wrap:balance]">
                  Comprendre le char à voile en 1 minute avant de monter dedans
                </h1>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Regarde la démo guidée avec voix off, puis pilote avec seulement 2 commandes :
                  <strong> Direction</strong> et <strong>Écoute</strong>.
                </p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-300 pt-1.5 border-t border-white/8">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-sm bg-sky-400 shrink-0" aria-hidden="true" />
                    Border
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-sm bg-emerald-400 shrink-0" aria-hidden="true" />
                    Optimal
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-sm bg-orange-500 shrink-0" aria-hidden="true" />
                    Choquer
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={onStartDemo}
                  className="w-full min-h-[46px] px-4 rounded-2xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display font-extrabold text-xs flex items-center justify-center gap-2 shadow-lg active:scale-[0.98] transition-transform cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-slate-950 shrink-0" aria-hidden="true" />
                  Démonstration (Voix off)
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDismissedVictory(false);
                    onStartPractice('first_lap');
                  }}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/14 text-white font-display font-bold text-xs flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform cursor-pointer"
                >
                  Mon 1er tour (2 commandes)
                </button>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setDismissedVictory(false);
                      onStartPractice('gust_reflex');
                    }}
                    className="min-h-[38px] px-2 rounded-xl bg-amber-500/12 hover:bg-amber-500/20 border border-amber-400/35 text-amber-200 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    Rafale
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDismissedVictory(false);
                      onStartPractice('parking_garage');
                    }}
                    className="min-h-[38px] px-2 rounded-xl bg-sky-500/12 hover:bg-sky-500/20 border border-sky-400/35 text-sky-200 text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Flag className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    Garage
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-4 sm:p-6 space-y-4 sm:space-y-5">
              <div className="space-y-2">
                <h1 className="font-display text-xl sm:text-[26px] font-bold text-white leading-tight [text-wrap:balance]">
                  Comprendre le char à voile en 1 minute avant de monter dedans
                </h1>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  Un outil très simple pensé pour les débutants : regarde la démonstration animée
                  avec voix off, puis fais ton premier tour virtuel avec seulement deux commandes.
                </p>
              </div>

              {/* 2 Simple Visual Pillars (no nested card clutter) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-white/10">
                <div className="pt-2.5 sm:pt-3 space-y-1">
                  <div className="text-xs font-bold text-sky-300 flex items-center gap-1.5">
                    <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />
                    Seulement 2 commandes
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    <strong>Direction</strong> (gauche / droite) et <strong>Écoute</strong> (relâcher
                    ou tirer la corde). Rien de plus.
                  </p>
                </div>
                <div className="pt-1 sm:pt-3 space-y-1">
                  <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                    <Wind className="w-4 h-4 shrink-0" aria-hidden="true" />
                    Vent &amp; flèches sur la voile
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Les flèches sur la plage et les 3 flèches en direct sur la voile te montrent
                    immédiatement quand le char accélère.
                  </p>
                </div>
              </div>

              {/* Vector Color Legend (3 petites flèches sur la voile) */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-300 pt-2 border-t border-white/8">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-sky-400 shrink-0" aria-hidden="true" />
                  Voile ouverte (faseye → border)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400 shrink-0" aria-hidden="true" />
                  Réglage optimal (poussée max)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-orange-500 shrink-0" aria-hidden="true" />
                  Trop bordée (décroche → choquer)
                </span>
              </div>

              {/* Primary & Secondary CTAs */}
              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={onStartDemo}
                  className="w-full min-h-[52px] px-5 rounded-2xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display font-extrabold text-sm sm:text-[15px] flex items-center justify-center gap-2.5 shadow-lg active:scale-[0.98] transition-transform cursor-pointer"
                >
                  <Play className="w-5 h-5 fill-slate-950 shrink-0" aria-hidden="true" />
                  Regarder la démonstration (Voix off)
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDismissedVictory(false);
                    onStartPractice('first_lap');
                  }}
                  className="w-full min-h-[46px] px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 border border-white/14 text-white font-display font-bold text-xs sm:text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-transform cursor-pointer"
                >
                  Passer directement à mon 1er tour (2 commandes)
                </button>

                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setDismissedVictory(false);
                      onStartPractice('gust_reflex');
                    }}
                    className="min-h-[44px] px-3 rounded-xl bg-amber-500/12 hover:bg-amber-500/20 border border-amber-400/35 text-amber-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    Réflexe rafale
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDismissedVictory(false);
                      onStartPractice('parking_garage');
                    }}
                    className="min-h-[44px] px-3 rounded-xl bg-sky-500/12 hover:bg-sky-500/20 border border-sky-400/35 text-sky-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Flag className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    Arrêt au garage
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    );
  }

  // =========================================================================
  // PHASE 2: LIVE 3D DEMONSTRATION MOVIE WITH FRENCH VOICE-OVER
  // =========================================================================
  if (phase === 'demo') {
    const speedKmh = telemetry ? Math.round(telemetry.speedKmh) : 0;

    return (
      <>
        {/* Slim Top Cinema Strip */}
        <header
          className="fixed z-20 flex items-center justify-between gap-2 pointer-events-none"
          style={{
            top: isShortLandscape
              ? 'max(0.45rem, env(safe-area-inset-top))'
              : 'max(0.6rem, env(safe-area-inset-top))',
            left: 'max(0.625rem, env(safe-area-inset-left))',
            right: 'max(0.625rem, env(safe-area-inset-right))',
          }}
        >
          <div
            className={`pointer-events-auto flex items-center gap-2.5 sm:gap-3 bg-[#0b121e]/92 border border-white/14 rounded-2xl text-white ${
              isShortLandscape ? 'px-3 py-1.5' : 'px-3 sm:px-3.5 py-2'
            }`}
          >
            <span className="text-xs font-bold text-emerald-300 whitespace-nowrap">
              Démo · {demoStepIndex + 1}/{NOVICE_DEMO_STEPS.length}
            </span>
            <span className="w-px h-4 bg-white/15" aria-hidden="true" />
            <span className="font-mono-tabular text-xs sm:text-sm font-bold text-white whitespace-nowrap">
              {speedKmh} km/h
            </span>
            {!isShortLandscape && (
              <span className="hidden md:inline text-xs text-slate-300 whitespace-nowrap">
                · Vent 15 nds · Bleu : border · Vert : optimal · Orange : choquer
              </span>
            )}
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleVoiceMuted}
              aria-label={voiceMuted ? 'Activer la voix off' : 'Couper la voix off'}
              className={`${
                isShortLandscape ? 'min-h-[38px] px-2.5' : 'min-h-[44px] px-3'
              } rounded-2xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                voiceMuted
                  ? 'bg-slate-900/92 border-white/15 text-slate-300'
                  : 'bg-emerald-500/22 border-emerald-400/50 text-emerald-200'
              }`}
            >
              {voiceMuted ? (
                <VolumeX className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{voiceMuted ? 'Voix coupée' : 'Voix off'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenIntro}
              aria-label="Retour accueil Découverte"
              className={`${
                isShortLandscape ? 'min-h-[38px] min-w-[38px]' : 'min-h-[44px] min-w-[44px]'
              } rounded-2xl bg-[#0b121e]/92 border border-white/15 text-slate-200 flex items-center justify-center cursor-pointer`}
            >
              <Home className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Live Animated Visual Command Indicators (Desktop / Tablet only — hidden on phone portrait & short landscape so 3D yacht stays unobstructed) */}
        {!isShortLandscape && (
          <>
            <div
              className="fixed left-3 z-20 pointer-events-none hidden md:block"
              style={{ bottom: '11.5rem' }}
            >
              <div
                className={`w-[164px] rounded-2xl bg-[#0b121e]/88 border px-3 py-2 text-white ${
                  currentStep.highlightControl === 'gybe' ||
                  currentStep.highlightControl === 'stop_wind'
                    ? 'border-sky-400'
                    : 'border-white/14'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-bold text-slate-300 mb-1.5">
                  <span>Direction</span>
                  <span className="text-sky-300">
                    {demoAutopilotSteer > 0.12
                      ? 'Droite →'
                      : demoAutopilotSteer < -0.12
                        ? '← Gauche'
                        : 'Tout droit'}
                  </span>
                </div>
                <div className="relative h-6 rounded-xl bg-slate-900 border border-white/10">
                  <div className="absolute left-1/2 top-1 bottom-1 w-px bg-white/15" />
                  <div
                    className="absolute top-1/2 -mt-2.5 -ml-2.5 w-5 h-5 rounded-lg bg-sky-400 border border-white transition-[left] duration-100"
                    style={{
                      left: `${50 + Math.max(-1, Math.min(1, demoAutopilotSteer)) * 38}%`,
                    }}
                  />
                </div>
              </div>
            </div>

            <div
              className="fixed right-3 z-20 pointer-events-none hidden md:block"
              style={{ bottom: '11.5rem' }}
            >
              <div
                className={`w-[86px] rounded-2xl bg-[#0b121e]/88 border px-2.5 py-2 flex flex-col items-center text-white ${
                  currentStep.highlightControl === 'sheet_open' ||
                  currentStep.highlightControl === 'sheet_pull' ||
                  currentStep.highlightControl === 'gybe' ||
                  currentStep.highlightControl === 'stop_wind'
                    ? 'border-orange-400'
                    : 'border-white/14'
                }`}
              >
                <div className="text-[10px] font-bold text-slate-200 mb-1">Écoute</div>
                <span className="text-[9px] font-semibold text-sky-300">Relâcher</span>
                <div className="relative w-3 h-20 my-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="absolute top-0 left-0 right-0 bg-orange-400 rounded-full transition-[height] duration-100"
                    style={{ height: `${Math.round(demoAutopilotSheet * 100)}%` }}
                  />
                </div>
                <span className="text-[9px] font-semibold text-orange-300">Border</span>
                <div className="font-mono-tabular text-[11px] font-bold text-white mt-1">
                  {Math.round(demoAutopilotSheet * 100)}%
                </div>
              </div>
            </div>
          </>
        )}

        {/* Bottom Cinema Narration & Playback Dock */}
        <div
          className="fixed z-20 flex justify-center pointer-events-none"
          style={{
            bottom: isShortLandscape
              ? 'max(0.45rem, env(safe-area-inset-bottom))'
              : 'max(0.75rem, env(safe-area-inset-bottom))',
            left: 'max(0.625rem, env(safe-area-inset-left))',
            right: 'max(0.625rem, env(safe-area-inset-right))',
          }}
        >
          <div
            className={`pointer-events-auto w-full max-w-2xl rounded-2xl bg-[#0b121e]/94 border border-white/15 text-white shadow-2xl ${
              isShortLandscape ? 'px-3 py-2 space-y-1.5' : 'px-3.5 sm:px-4 py-3 sm:py-3.5 space-y-2.5 sm:space-y-3'
            }`}
          >
            {/* Clickable 7-Chapter Progress Bar */}
            <div className="grid grid-cols-7 gap-1">
              {NOVICE_DEMO_STEPS.map((st, idx) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onJumpDemoStep(idx)}
                  title={st.title}
                  className={`group cursor-pointer text-left ${isShortLandscape ? 'py-0.5' : 'py-1'}`}
                >
                  <div
                    className={`h-1.5 rounded-full transition-colors ${
                      idx < demoStepIndex
                        ? 'bg-emerald-400'
                        : idx === demoStepIndex
                          ? 'bg-sky-400'
                          : 'bg-slate-700 group-hover:bg-slate-600'
                    }`}
                  />
                  {!isShortLandscape && (
                    <div
                      className={`hidden sm:block text-[10px] mt-1 truncate ${
                        idx === demoStepIndex ? 'text-sky-300 font-bold' : 'text-slate-400'
                      }`}
                    >
                      {st.shortLabel}
                    </div>
                  )}
                </button>
              ))}
            </div>

            {/* Active Chapter Subtitle */}
            {isShortLandscape ? (
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-display text-xs font-bold text-sky-300 truncate">
                    {currentStep.title}
                  </div>
                  <p className="text-[11px] text-slate-100 leading-snug line-clamp-2">
                    {currentStep.caption}
                  </p>
                </div>

                {/* Inline compact playback controls on phone landscape */}
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onJumpDemoStep(Math.max(0, demoStepIndex - 1))}
                    disabled={demoStepIndex === 0}
                    aria-label="Étape précédente"
                    className="min-h-[36px] min-w-[36px] rounded-xl bg-slate-900 border border-white/12 text-slate-200 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                  >
                    <SkipBack className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={onToggleDemoPause}
                    aria-label={demoPaused ? 'Reprendre' : 'Pause'}
                    className="min-h-[36px] min-w-[36px] rounded-xl bg-slate-900 border border-white/14 text-white flex items-center justify-center cursor-pointer"
                  >
                    {demoPaused ? (
                      <Play className="w-3.5 h-3.5 fill-white" aria-hidden="true" />
                    ) : (
                      <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onJumpDemoStep(Math.min(NOVICE_DEMO_STEPS.length - 1, demoStepIndex + 1))
                    }
                    disabled={isLastDemoStep}
                    aria-label="Étape suivante"
                    className="min-h-[36px] min-w-[36px] rounded-xl bg-slate-900 border border-white/12 text-slate-200 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                  >
                    <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDismissedVictory(false);
                      onStartPractice();
                    }}
                    className="min-h-[36px] px-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display font-extrabold text-xs flex items-center gap-1 cursor-pointer whitespace-nowrap ml-1"
                  >
                    <Play className="w-3.5 h-3.5 fill-slate-950 shrink-0" aria-hidden="true" />
                    {isLastDemoStep ? 'Essayer !' : 'Pratiquer'}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="space-y-1">
                  <div className="font-display text-sm sm:text-base font-bold text-sky-300">
                    {currentStep.title}
                  </div>
                  <p className="text-xs sm:text-sm text-slate-100 leading-relaxed">
                    {currentStep.caption}
                  </p>
                  <div className="text-[11px] text-slate-400">{currentStep.tip}</div>
                </div>

                {/* Playback & Launch Controls */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/10">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onJumpDemoStep(Math.max(0, demoStepIndex - 1))}
                      disabled={demoStepIndex === 0}
                      aria-label="Étape précédente"
                      className="min-h-[42px] min-w-[42px] rounded-xl bg-slate-900 border border-white/12 text-slate-200 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                    >
                      <SkipBack className="w-4 h-4" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={onToggleDemoPause}
                      className="min-h-[42px] px-3.5 rounded-xl bg-slate-900 border border-white/14 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      {demoPaused ? (
                        <>
                          <Play className="w-4 h-4 fill-white" aria-hidden="true" />
                          Reprendre
                        </>
                      ) : (
                        <>
                          <Pause className="w-4 h-4" aria-hidden="true" />
                          Pause
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onJumpDemoStep(Math.min(NOVICE_DEMO_STEPS.length - 1, demoStepIndex + 1))
                      }
                      disabled={isLastDemoStep}
                      aria-label="Étape suivante"
                      className="min-h-[42px] min-w-[42px] rounded-xl bg-slate-900 border border-white/12 text-slate-200 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                    >
                      <SkipForward className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    {isLastDemoStep && (
                      <button
                        type="button"
                        onClick={() => onJumpDemoStep(0)}
                        className="min-h-[42px] px-3 rounded-xl bg-slate-900 border border-white/14 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        Revoir
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setDismissedVictory(false);
                        onStartPractice();
                      }}
                      className="min-h-[42px] px-3.5 sm:px-4 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display font-extrabold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-4 h-4 fill-slate-950 shrink-0" aria-hidden="true" />
                      {isLastDemoStep ? 'À moi d’essayer !' : 'Passer à la pratique'}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </>
    );
  }

  // =========================================================================
  // PHASE 3: HYPER-SIMPLE NOVICE PRACTICE MODE (ONLY 2 CONTROLS + GUIDED LAP)
  // =========================================================================
  const speedKmh = telemetry ? Math.round(telemetry.speedKmh) : 0;
  // Signed relative wind arrow pointing where the wind pushes the yacht
  const windArrowDeg = telemetry
    ? telemetry.trueWindFromDeg - telemetry.headingDeg + 180
    : 90;
  const compactHint = isNarrowPortrait || isShortLandscape;
  const sailHint =
    !telemetry
      ? 'Écoute'
      : telemetry.sailFlow === 'optimal'
        ? compactHint
          ? 'Optimal'
          : 'Voile optimale'
        : telemetry.sailFlow === 'faseye'
          ? compactHint
            ? 'Border +'
            : 'Tire l’écoute (Border)'
          : compactHint
            ? 'Choquer -'
            : 'Relâche un peu';

  const sailHintColor =
    !telemetry
      ? 'text-slate-300'
      : telemetry.sailFlow === 'optimal'
        ? 'text-emerald-300'
        : telemetry.sailFlow === 'faseye'
          ? 'text-sky-300'
          : 'text-amber-300';

  const headerBtnSize = isShortLandscape ? 'min-h-[38px] min-w-[38px]' : 'min-h-[44px] min-w-[44px]';

  return (
    <>
      {/* Ultra-Simple Top Strip — Zero horizontal overflow on 360px portrait & ultra-slim in landscape */}
      <header
        className="fixed z-20 flex items-center justify-between gap-1.5 sm:gap-2 pointer-events-none"
        style={{
          top: isShortLandscape
            ? 'max(0.4rem, env(safe-area-inset-top))'
            : 'max(0.55rem, env(safe-area-inset-top))',
          left: 'max(0.625rem, env(safe-area-inset-left))',
          right: 'max(0.625rem, env(safe-area-inset-right))',
        }}
      >
        {/* Essential Speed + Wind Arrow + Sail Feedback */}
        <div
          className={`pointer-events-auto flex items-center bg-[#0b121e]/90 border border-white/14 rounded-2xl text-white shrink-0 ${
            isShortLandscape
              ? 'gap-2 px-2.5 py-1'
              : isNarrowPortrait
                ? 'gap-2 px-2.5 py-1.5'
                : 'gap-3 px-3.5 py-2'
          }`}
        >
          <div className="flex items-baseline gap-1">
            <span
              className={`font-display font-bold tabular-nums leading-none ${
                isShortLandscape ? 'text-lg' : isNarrowPortrait ? 'text-xl' : 'text-2xl'
              }`}
            >
              {speedKmh}
            </span>
            <span className="text-[10px] sm:text-[11px] font-semibold text-slate-300">km/h</span>
          </div>

          <div className="w-px h-5 sm:h-6 bg-white/15" aria-hidden="true" />

          <div className="flex items-center gap-1.5 sm:gap-2">
            <span
              className={`${
                isShortLandscape ? 'w-6 h-6' : 'w-7 h-7'
              } rounded-full bg-sky-500/22 border border-sky-300/55 flex items-center justify-center shrink-0`}
              title="Direction du vent"
            >
              <Navigation
                className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-200 fill-sky-300/35 transition-transform duration-150"
                style={{ transform: `rotate(${windArrowDeg}deg)` }}
                aria-hidden="true"
              />
            </span>
            <div className="leading-tight">
              <div className="font-mono-tabular text-[11px] sm:text-xs font-bold text-sky-200 whitespace-nowrap">
                {telemetry ? Math.round(telemetry.trueWindKts) : 15} nds
              </div>
              <div className={`text-[10px] sm:text-[11px] font-semibold whitespace-nowrap ${sailHintColor}`}>
                {sailHint}
              </div>
            </div>
          </div>
        </div>

        {/* Right Actions: Compact 3-button group + popover on narrow portrait, direct buttons on wider screens */}
        <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5 shrink-0">
          {!isNarrowPortrait && (
            <button
              type="button"
              onClick={onStartDemo}
              className={`${
                isShortLandscape ? 'min-h-[38px] px-2.5' : 'min-h-[44px] px-3'
              } rounded-2xl bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap`}
            >
              <Play className="w-3.5 h-3.5 fill-emerald-200 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{isShortLandscape ? 'Démo' : 'Revoir démo'}</span>
              <span className="sm:hidden">Démo</span>
            </button>
          )}

          {!isShortLandscape && !isNarrowPortrait && (
            <button
              type="button"
              onClick={onToggleSailVectors}
              title="Afficher ou masquer les 3 flèches sur la voile"
              className={`hidden md:flex min-h-[44px] px-3 rounded-2xl border text-xs font-bold items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                showSailVectors
                  ? 'bg-sky-500/20 border-sky-400/45 text-sky-200'
                  : 'bg-[#0b121e]/90 border-white/14 text-slate-300'
              }`}
            >
              <Wind className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Flèches voile
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setDismissedVictory(false);
              onResetPractice();
            }}
            aria-label="Recommencer au départ"
            title="Recommencer au départ"
            className={`${headerBtnSize} rounded-2xl bg-[#0b121e]/90 border border-white/14 text-slate-200 flex items-center justify-center cursor-pointer`}
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
          </button>

          {isNarrowPortrait ? (
            <button
              type="button"
              onClick={() => setMoreMenuOpen((v) => !v)}
              aria-label="Options Découverte"
              aria-expanded={moreMenuOpen}
              className={`min-h-[44px] min-w-[44px] rounded-2xl border flex items-center justify-center cursor-pointer ${
                moreMenuOpen
                  ? 'bg-sky-400 border-sky-300 text-slate-950'
                  : 'bg-[#0b121e]/90 border-white/14 text-slate-100'
              }`}
            >
              {moreMenuOpen ? (
                <X className="w-4 h-4" aria-hidden="true" />
              ) : (
                <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onOpenSpotify}
                aria-label="Ouvrir la musique Spotify"
                title="Musique · Spotify"
                className={`${headerBtnSize} rounded-2xl border flex items-center justify-center cursor-pointer ${
                  spotifyActive
                    ? 'bg-[#1DB954]/22 border-[#1DB954]/55 text-[#1DB954]'
                    : 'bg-[#0b121e]/90 border-white/14 text-slate-200'
                }`}
              >
                <Music className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={onToggleVoiceMuted}
                aria-label={voiceMuted ? 'Activer la voix coach' : 'Couper la voix coach'}
                className={`${headerBtnSize} rounded-2xl bg-[#0b121e]/90 border border-white/14 text-slate-200 flex items-center justify-center cursor-pointer`}
              >
                {voiceMuted ? (
                  <VolumeX className="w-4 h-4 text-slate-400" aria-hidden="true" />
                ) : (
                  <Volume2 className="w-4 h-4 text-emerald-300" aria-hidden="true" />
                )}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onOpenIntro}
            aria-label="Accueil Découverte"
            title="Accueil et changement de version"
            className={`${headerBtnSize} rounded-2xl bg-[#0b121e]/90 border border-white/14 text-sky-200 flex items-center justify-center cursor-pointer`}
          >
            <Home className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Narrow Portrait Quick Options Popover (keeps header 100% overflow-free on 360px phones) */}
      {isNarrowPortrait && moreMenuOpen && (
        <>
          <div
            className="fixed inset-0 z-25 pointer-events-auto"
            onClick={() => setMoreMenuOpen(false)}
            aria-hidden="true"
          />
          <div
            className="fixed z-30 w-56 rounded-2xl bg-[#0b1322] border border-white/16 p-2 shadow-2xl space-y-1.5 pointer-events-auto"
            style={{
              top: 'max(3.85rem, calc(env(safe-area-inset-top) + 3.35rem))',
              right: 'max(0.625rem, env(safe-area-inset-right))',
            }}
          >
            <button
              type="button"
              onClick={() => {
                setMoreMenuOpen(false);
                onStartDemo();
              }}
              className="w-full min-h-[44px] px-3 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-bold flex items-center gap-2 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-emerald-200 shrink-0" aria-hidden="true" />
              Revoir la démo
            </button>
            <button
              type="button"
              onClick={() => {
                onToggleVoiceMuted();
                setMoreMenuOpen(false);
              }}
              className="w-full min-h-[44px] px-3 rounded-xl bg-slate-900 border border-white/10 text-slate-100 text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                {voiceMuted ? (
                  <VolumeX className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                ) : (
                  <Volume2 className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
                )}
                Voix coach
              </span>
              <span className={voiceMuted ? 'text-slate-400' : 'text-emerald-300 font-bold'}>
                {voiceMuted ? 'Off' : 'On'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                onToggleSailVectors();
                setMoreMenuOpen(false);
              }}
              className="w-full min-h-[44px] px-3 rounded-xl bg-slate-900 border border-white/10 text-slate-100 text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Wind className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                Flèches voile
              </span>
              <span className={showSailVectors ? 'text-sky-300 font-bold' : 'text-slate-400'}>
                {showSailVectors ? 'On' : 'Off'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMoreMenuOpen(false);
                onOpenSpotify();
              }}
              className="w-full min-h-[44px] px-3 rounded-xl bg-slate-900 border border-white/10 text-slate-100 text-xs font-semibold flex items-center gap-2 cursor-pointer"
            >
              <Music className="w-4 h-4 text-[#1DB954] shrink-0" aria-hidden="true" />
              Musique · Spotify
            </button>
          </div>
        </>
      )}

      {/* Compact Atelier Switcher + Coach Banner (1er tour / Réflexe Rafale / Arrêt au Garage) */}
      {(() => {
        const isVictory =
          (activity === 'first_lap' && practiceStage === 'completed') ||
          (activity === 'gust_reflex' && gustStage === 'saved') ||
          (activity === 'parking_garage' && parkingStage === 'parked');
        const isGustCapsized = activity === 'gust_reflex' && gustStage === 'capsized';
        const isUrgentGust = activity === 'gust_reflex' && gustStage === 'gust_alert';

        const bannerTitle =
          activity === 'first_lap'
            ? currentPracticeSpec.title
            : activity === 'gust_reflex'
              ? currentGustSpec.title
              : currentParkingSpec.title;

        let bannerInstruction =
          activity === 'first_lap'
            ? currentPracticeSpec.instruction
            : activity === 'gust_reflex'
              ? currentGustSpec.instruction
              : currentParkingSpec.instruction;

        if (activity === 'parking_garage' && parkingStage !== 'parked') {
          if (parkingFeedback === 'overshot') {
            bannerInstruction =
              'Tu as dépassé les 4 plots ! Appuie sur Recommencer et tourne face au vent un peu plus tôt.';
          } else if (parkingFeedback === 'short') {
            bannerInstruction =
              'Un peu trop court : repars quelques mètres au travers pour entrer dans le rectangle vert.';
          }
        }

        return (
          <>
            {!isVictory && !isGustCapsized && (
              <div
                className={`fixed z-15 flex pointer-events-none ${
                  isShortLandscape
                    ? 'flex-row items-center justify-center gap-2'
                    : 'flex-col items-center gap-1.5'
                }`}
                style={{
                  top: isShortLandscape
                    ? 'max(3.15rem, calc(env(safe-area-inset-top) + 2.75rem))'
                    : isNarrowPortrait
                      ? 'max(3.85rem, calc(env(safe-area-inset-top) + 3.35rem))'
                      : 'max(4.15rem, calc(env(safe-area-inset-top) + 3.55rem))',
                  left: 'max(0.625rem, env(safe-area-inset-left))',
                  right: 'max(0.625rem, env(safe-area-inset-right))',
                }}
              >
                {/* Segmented 3-Atelier Selector */}
                <div className="pointer-events-auto inline-flex items-center gap-1 p-0.5 sm:p-1 rounded-xl bg-[#0b121e]/90 border border-white/14 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setDismissedVictory(false);
                      onStartPractice('first_lap');
                    }}
                    className={`px-2 sm:px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                      activity === 'first_lap'
                        ? 'bg-emerald-400 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    1er tour
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDismissedVictory(false);
                      onStartPractice('gust_reflex');
                    }}
                    className={`px-2 sm:px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                      activity === 'gust_reflex'
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {isShortLandscape ? 'Rafale' : 'Réflexe rafale'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDismissedVictory(false);
                      onStartPractice('parking_garage');
                    }}
                    className={`px-2 sm:px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                      activity === 'parking_garage'
                        ? 'bg-sky-400 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {isShortLandscape ? 'Garage' : 'Arrêt garage'}
                  </button>
                </div>

                {/* Active Coach Guidance Box */}
                {isShortLandscape ? (
                  <div
                    className={`min-w-0 max-w-md rounded-xl px-2.5 py-1 text-left shadow-lg border flex items-center gap-1.5 ${
                      isUrgentGust
                        ? 'bg-[#2a1208]/95 border-amber-400 text-amber-100'
                        : 'bg-[#0b121e]/90 border-sky-400/35 text-slate-100'
                    }`}
                  >
                    <span
                      className={`text-[11px] font-display font-bold shrink-0 ${
                        isUrgentGust ? 'text-amber-300' : 'text-sky-300'
                      }`}
                    >
                      {bannerTitle}
                      {activity === 'parking_garage' ? ` · ${parkingDistM} m` : ''} :
                    </span>
                    <span className="text-[11px] text-slate-100 truncate">
                      {bannerInstruction}
                    </span>
                  </div>
                ) : (
                  <div
                    className={`w-full max-w-md rounded-2xl px-3 sm:px-3.5 py-1.5 sm:py-2 text-center shadow-lg border ${
                      isUrgentGust
                        ? 'bg-[#2a1208]/95 border-amber-400 text-amber-100'
                        : 'bg-[#0b121e]/90 border-sky-400/35 text-slate-100'
                    }`}
                  >
                    <div
                      className={`text-xs font-display font-bold flex items-center justify-center gap-2 ${
                        isUrgentGust ? 'text-amber-300' : 'text-sky-300'
                      }`}
                    >
                      <span>{bannerTitle}</span>
                      {activity === 'parking_garage' && (
                        <span className="font-mono-tabular text-emerald-300">
                          · {parkingDistM} m
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] sm:text-xs text-slate-100 mt-0.5 leading-snug">
                      {bannerInstruction}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Victory Modal (Progressive School Curriculum: 1er tour -> Réflexe Rafale -> Arrêt au Garage) */}
            {isVictory && !dismissedVictory && (
              <div className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-4 bg-[#070d17]/68 pointer-events-auto overflow-y-auto">
                <div
                  className={`w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-3xl bg-[#0b1322] border border-emerald-400/45 text-center text-white shadow-2xl ${
                    isShortLandscape ? 'p-4 space-y-2.5' : 'p-6 space-y-4'
                  }`}
                >
                  {!isShortLandscape && (
                    <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-400/45 text-emerald-300 flex items-center justify-center mx-auto">
                      <CheckCircle2 className="w-7 h-7" aria-hidden="true" />
                    </div>
                  )}
                  <div className="space-y-1">
                    <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                      {activity === 'first_lap'
                        ? 'Premier tour de char à voile virtuel réussi !'
                        : activity === 'gust_reflex'
                          ? 'Réflexe rafale validé !'
                          : 'Arrêt parfait dans le garage !'}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                      {activity === 'first_lap'
                        ? 'Bravo ! Tu maîtrises les bases : travers, border, empannage et arrêt face au vent. Teste maintenant le réflexe sécurité en rafale ou l’arrêt au garage !'
                        : activity === 'gust_reflex'
                          ? 'Excellent réflexe : en relâchant l’écoute dès que la roue lève, tu gardes toujours le contrôle du char sur la plage.'
                          : 'Char immobilisé entre les 4 plots, nez face au vent et écoute relâchée. On t’attend sur la plage de Lestrevet pour les vraies sensations !'}
                    </p>
                  </div>
                  <div className="space-y-2 pt-1">
                    {activity === 'first_lap' && (
                      <button
                        type="button"
                        onClick={() => {
                          setDismissedVictory(false);
                          onStartPractice('gust_reflex');
                        }}
                        className="w-full min-h-[44px] sm:min-h-[48px] rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-extrabold text-sm cursor-pointer"
                      >
                        Atelier suivant : Réflexe rafale
                      </button>
                    )}
                    {activity === 'gust_reflex' && (
                      <button
                        type="button"
                        onClick={() => {
                          setDismissedVictory(false);
                          onStartPractice('parking_garage');
                        }}
                        className="w-full min-h-[44px] sm:min-h-[48px] rounded-2xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-display font-extrabold text-sm cursor-pointer"
                      >
                        Atelier suivant : Arrêt au garage (4 plots)
                      </button>
                    )}
                    {activity === 'parking_garage' && (
                      <button
                        type="button"
                        onClick={() => setDismissedVictory(true)}
                        className="w-full min-h-[44px] sm:min-h-[48px] rounded-2xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display font-extrabold text-sm cursor-pointer"
                      >
                        Continuer à rouler sur la plage
                      </button>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setDismissedVictory(false);
                          onResetPractice();
                        }}
                        className="min-h-[42px] rounded-xl bg-slate-900 border border-white/14 text-xs font-bold text-white cursor-pointer"
                      >
                        Refaire l’atelier
                      </button>
                      {activity === 'first_lap' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setDismissedVictory(false);
                            onStartPractice('parking_garage');
                          }}
                          className="min-h-[42px] rounded-xl bg-slate-900 border border-white/14 text-xs font-bold text-sky-300 cursor-pointer"
                        >
                          Arrêt au garage
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSwitchUiMode('mobile')}
                          className="min-h-[42px] rounded-xl bg-slate-900 border border-white/14 text-xs font-bold text-sky-300 cursor-pointer"
                        >
                          Version complète
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Gust Reflex Capsize Coaching Modal */}
            {isGustCapsized && (
              <div className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-4 bg-[#070d17]/68 pointer-events-auto overflow-y-auto">
                <div
                  className={`w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-3xl bg-[#0b1322] border border-amber-400/55 text-center text-white shadow-2xl ${
                    isShortLandscape ? 'p-4 space-y-2.5' : 'p-6 space-y-4'
                  }`}
                >
                  {!isShortLandscape && (
                    <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-400/45 text-amber-300 flex items-center justify-center mx-auto">
                      <AlertTriangle className="w-7 h-7" aria-hidden="true" />
                    </div>
                  )}
                  <div className="space-y-1">
                    <h2 className="font-display text-lg sm:text-xl font-bold text-white">
                      {currentGustSpec.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                      {currentGustSpec.instruction}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDismissedVictory(false);
                      onResetPractice();
                    }}
                    className="w-full min-h-[46px] rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                    Réessayer la rafale
                  </button>
                </div>
              </div>
            )}

            {/* Generic Capsize Recovery (outside Gust Drill modal) */}
            {telemetry?.capsized && !isGustCapsized && (
              <div
                className="fixed inset-x-0 z-20 flex justify-center px-4 pointer-events-none"
                style={{ top: isShortLandscape ? '5.75rem' : '9rem' }}
              >
                <button
                  type="button"
                  onClick={onResetPractice}
                  className="pointer-events-auto min-h-[46px] px-5 rounded-2xl bg-amber-400 text-slate-950 font-display font-bold text-sm flex items-center gap-2 shadow-xl cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  Redresser le char
                </button>
              </div>
            )}
          </>
        );
      })()}

      {/* ================================================================= */}
      {/* COMMAND 1 (Bottom-Left): DIRECTION (Gauche / Droite)              */}
      {/* ================================================================= */}
      <div
        className="fixed z-20 pointer-events-auto select-none touch-none space-y-1"
        style={{
          left: 'max(0.625rem, env(safe-area-inset-left))',
          bottom: isShortLandscape
            ? 'max(0.6rem, env(safe-area-inset-bottom))'
            : 'max(0.9rem, env(safe-area-inset-bottom))',
        }}
      >
        {!isShortLandscape && (
          <div className="text-[11px] font-bold text-slate-200 px-1 flex items-center justify-between">
            <span>1. Direction</span>
            <span className="hidden md:inline text-[10px] font-medium text-slate-400">← / →</span>
          </div>
        )}
        <div
          ref={steerTrackRef}
          role="slider"
          aria-label="Direction gauche droite"
          aria-valuemin={-100}
          aria-valuemax={100}
          aria-valuenow={Math.round(displaySteer * 100)}
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            steerPointerIdRef.current = e.pointerId;
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // ignore
            }
            updateSteerFromPointer(e.clientX);
          }}
          onPointerMove={(e) => {
            if (steerPointerIdRef.current === e.pointerId) {
              e.preventDefault();
              e.stopPropagation();
              updateSteerFromPointer(e.clientX);
            }
          }}
          onPointerUp={(e) => releaseSteer(e.pointerId)}
          onPointerCancel={(e) => releaseSteer(e.pointerId)}
          onLostPointerCapture={(e) => releaseSteer(e.pointerId)}
          className={`relative rounded-2xl bg-[#0b121e]/88 border border-white/20 flex items-center justify-between px-2.5 sm:px-3 cursor-ew-resize ${
            isShortLandscape
              ? 'w-[164px] h-[50px]'
              : isNarrowPortrait
                ? 'w-[170px] h-[58px]'
                : 'w-[188px] sm:w-[228px] h-[66px]'
          }`}
        >
          <ChevronLeft className="w-5 h-5 text-sky-300 shrink-0" aria-hidden="true" />
          <span className="text-[10px] sm:text-[11px] font-semibold text-slate-300 pointer-events-none">
            Gauche · Droite
          </span>
          <ChevronRight className="w-5 h-5 text-sky-300 shrink-0" aria-hidden="true" />

          <div
            className="absolute left-1/2 top-2 bottom-2 w-px bg-white/18 pointer-events-none"
            aria-hidden="true"
          />

          <div
            className={`absolute top-1/2 rounded-xl bg-sky-400 border-2 border-white shadow-lg pointer-events-none ${
              isShortLandscape
                ? 'w-9 h-9 -mt-[18px] -ml-[18px]'
                : isNarrowPortrait
                  ? 'w-10 h-10 -mt-5 -ml-5'
                  : 'w-11 h-11 -mt-[22px] -ml-[22px]'
            }`}
            style={{
              left: `${50 + Math.max(-1, Math.min(1, displaySteer)) * 38}%`,
            }}
          />
        </div>
      </div>

      {/* ================================================================= */}
      {/* COMMAND 2 (Bottom-Right): ÉCOUTE — LA CORDE (Relâcher / Border)   */}
      {/* ================================================================= */}
      <div
        className="fixed z-20 flex flex-col items-end gap-1 pointer-events-auto select-none touch-none"
        style={{
          right: 'max(0.625rem, env(safe-area-inset-right))',
          bottom: isShortLandscape
            ? 'max(0.6rem, env(safe-area-inset-bottom))'
            : 'max(0.9rem, env(safe-area-inset-bottom))',
        }}
      >
        {!isShortLandscape && (
          <div className="text-[11px] font-bold text-slate-200 px-1 flex items-center gap-2">
            <span className="hidden md:inline text-[10px] font-medium text-slate-400">↑ / ↓</span>
            <span>2. Écoute</span>
          </div>
        )}

        <div
          ref={sheetTrackRef}
          role="slider"
          aria-label="Écoute de voile : relâcher ou border"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(displaySheetTrim * 100)}
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            sheetPointerIdRef.current = e.pointerId;
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // ignore
            }
            beginSheetDrag(e.clientY);
          }}
          onPointerMove={(e) => {
            if (sheetPointerIdRef.current === e.pointerId) {
              e.preventDefault();
              e.stopPropagation();
              updateSheetFromPointer(e.clientY);
            }
          }}
          onPointerUp={(e) => releaseSheet(e.pointerId)}
          onPointerCancel={(e) => releaseSheet(e.pointerId)}
          onLostPointerCapture={(e) => releaseSheet(e.pointerId)}
          className={`relative rounded-2xl bg-[#0b121e]/90 border-2 flex flex-col items-center justify-between py-2 touch-none cursor-ns-resize ${
            isShortLandscape
              ? 'w-[68px] h-[140px]'
              : isNarrowPortrait
                ? 'w-[74px] h-[168px]'
                : 'w-[84px] h-[204px] py-2.5'
          } ${
            activity === 'gust_reflex' && gustStage === 'gust_alert'
              ? 'border-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.45)]'
              : sheetDragging
                ? 'border-orange-400'
                : 'border-white/20'
          }`}
        >
          <span
            className={`text-[9px] sm:text-[10px] font-extrabold pointer-events-none ${
              activity === 'gust_reflex' && gustStage === 'gust_alert'
                ? 'text-amber-300'
                : 'text-sky-300'
            }`}
          >
            {activity === 'gust_reflex' && gustStage === 'gust_alert' ? '↑ LÂCHE !' : 'Relâcher'}
          </span>

          <div className="relative w-3 sm:w-3.5 flex-1 my-1.5 rounded-full bg-slate-800 overflow-hidden pointer-events-none">
            <div
              className={`absolute top-0 left-0 right-0 rounded-full ${
                sheetDragging ? '' : 'transition-[height] duration-75'
              } ${
                telemetry?.sailFlow === 'optimal'
                  ? 'bg-emerald-400'
                  : telemetry?.sailFlow === 'decroche'
                    ? 'bg-amber-400'
                    : 'bg-sky-400'
              }`}
              style={{ height: `${Math.round(displaySheetTrim * 100)}%` }}
            />
          </div>

          <span className="text-[9px] sm:text-[10px] font-bold text-orange-300 pointer-events-none">
            Border
          </span>

          <div
            className={`absolute left-1/2 rounded-xl bg-orange-500 border-2 border-white shadow-lg flex items-center justify-center pointer-events-none ${
              isShortLandscape
                ? 'w-12 h-7 -ml-6 -mt-[14px]'
                : isNarrowPortrait
                  ? 'w-13 h-8 -ml-[26px] -mt-4'
                  : 'w-14 h-9 -ml-7 -mt-[18px]'
            } ${sheetDragging ? 'scale-105' : 'transition-[top] duration-75'}`}
            style={{
              top: `${14 + displaySheetTrim * 72}%`,
            }}
          >
            <span className="font-mono-tabular text-[10px] sm:text-[11px] font-extrabold text-white">
              {Math.round(displaySheetTrim * 100)}%
            </span>
          </div>
        </div>
      </div>
    </>
  );
};
