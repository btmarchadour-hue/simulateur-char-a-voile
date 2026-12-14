import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Home,
  Monitor,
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
} from 'lucide-react';
import type { AppUiMode } from '../sim/mobileMotion';
import {
  NOVICE_DEMO_STEPS,
  NOVICE_PRACTICE_STAGES,
  type NovicePracticeStageId,
} from '../sim/noviceDemo';
import type { SimTelemetry } from '../sim/types';
import { ClubLogo } from './ClubLogo';

export type NovicePhase = 'intro' | 'demo' | 'practice';

interface NoviceExperienceProps {
  phase: NovicePhase;
  telemetry: SimTelemetry | null;
  demoStepIndex: number;
  demoPaused: boolean;
  demoAutopilotSteer: number;
  demoAutopilotSheet: number;
  voiceMuted: boolean;
  practiceStage: NovicePracticeStageId;
  showSailVectors: boolean;
  spotifyActive: boolean;
  onStartDemo: () => void;
  onStartPractice: () => void;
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
  telemetry,
  demoStepIndex,
  demoPaused,
  demoAutopilotSteer,
  demoAutopilotSheet,
  voiceMuted,
  practiceStage,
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
  const [touchSteerVal, setTouchSteerVal] = useState<number | null>(null);
  const [touchSheetVal, setTouchSheetVal] = useState<number | null>(null);
  const [sheetDragging, setSheetDragging] = useState(false);
  const [dismissedVictory, setDismissedVictory] = useState(false);

  const steerTrackRef = useRef<HTMLDivElement | null>(null);
  const sheetTrackRef = useRef<HTMLDivElement | null>(null);
  const steerPointerIdRef = useRef<number | null>(null);
  const sheetPointerIdRef = useRef<number | null>(null);
  const sheetGrabOffsetPxRef = useRef<number>(0);
  const sheetReleaseTimerRef = useRef<number>(0);

  const currentStep = NOVICE_DEMO_STEPS[demoStepIndex] ?? NOVICE_DEMO_STEPS[0];
  const currentPracticeSpec = NOVICE_PRACTICE_STAGES[practiceStage];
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
        className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#070d17]/78 pointer-events-auto overflow-y-auto"
        style={{
          paddingTop: 'max(1rem, env(safe-area-inset-top))',
          paddingBottom: 'max(1rem, env(safe-area-inset-bottom))',
        }}
      >
        <section
          aria-label="Version Découverte Char à Voile"
          className="w-full max-w-lg rounded-3xl bg-[#0b1322] border border-white/14 text-slate-100 shadow-2xl overflow-hidden my-auto"
        >
          {/* Top Brand + 3-Version Switcher */}
          <div className="px-5 pt-4 pb-3.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <ClubLogo variant="mark" size={34} />
              <div className="min-w-0">
                <div className="font-display text-sm font-bold text-white leading-tight truncate">
                  Char à Voile du Bout du Monde
                </div>
                <div className="text-xs text-slate-400 truncate">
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

          {/* Core Novice Message */}
          <div className="p-5 sm:p-6 space-y-5">
            <div className="space-y-2">
              <h1 className="font-display text-2xl sm:text-[26px] font-bold text-white leading-tight [text-wrap:balance]">
                Comprendre le char à voile en 1 minute avant de monter dedans
              </h1>
              <p className="text-sm text-slate-300 leading-relaxed">
                Un outil très simple pensé pour les débutants : regardez la démonstration animée
                avec voix off, puis faites votre premier tour virtuel avec seulement deux commandes.
              </p>
            </div>

            {/* 2 Simple Visual Pillars (no nested card clutter) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-white/10">
              <div className="pt-3 space-y-1">
                <div className="text-xs font-bold text-sky-300 flex items-center gap-1.5">
                  <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Seulement 2 commandes
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  <strong>Direction</strong> (gauche / droite) et <strong>Écoute</strong> (relâcher
                  ou tirer la corde). Rien de plus.
                </p>
              </div>
              <div className="pt-3 space-y-1">
                <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                  <Wind className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Vent &amp; vecteurs sur la voile
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Les flèches sur la plage et les vecteurs en direct sur la voile montrent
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
                className="w-full min-h-[54px] px-5 rounded-2xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display font-extrabold text-[15px] flex items-center justify-center gap-2.5 shadow-lg active:scale-[0.98] transition-transform cursor-pointer"
              >
                <Play className="w-5 h-5 fill-slate-950 shrink-0" aria-hidden="true" />
                Regarder la démonstration (Voix off)
              </button>

              <button
                type="button"
                onClick={() => {
                  setDismissedVictory(false);
                  onStartPractice();
                }}
                className="w-full min-h-[48px] px-5 rounded-2xl bg-slate-900 hover:bg-slate-800 border border-white/14 text-white font-display font-bold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-transform cursor-pointer"
              >
                Passer directement à mon 1er tour (2 commandes)
              </button>
            </div>
          </div>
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
          className="fixed left-3 right-3 z-20 flex items-center justify-between gap-2 pointer-events-none"
          style={{ top: 'max(0.6rem, env(safe-area-inset-top))' }}
        >
          <div className="pointer-events-auto flex items-center gap-3 bg-[#0b121e]/92 border border-white/14 rounded-2xl px-3.5 py-2 text-white">
            <span className="text-xs font-bold text-emerald-300 whitespace-nowrap">
              Démo guidée · {demoStepIndex + 1}/{NOVICE_DEMO_STEPS.length}
            </span>
            <span className="w-px h-4 bg-white/15" aria-hidden="true" />
            <span className="font-mono-tabular text-sm font-bold text-white whitespace-nowrap">
              {speedKmh} km/h
            </span>
            <span className="hidden md:inline text-xs text-slate-300 whitespace-nowrap">
              · Vent 15 nds · Bleu : réel · Cyan : apparent · Vert : poussée
            </span>
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleVoiceMuted}
              aria-label={voiceMuted ? 'Activer la voix off' : 'Couper la voix off'}
              className={`min-h-[44px] px-3 rounded-2xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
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
              className="min-h-[44px] min-w-[44px] rounded-2xl bg-[#0b121e]/92 border border-white/15 text-slate-200 flex items-center justify-center cursor-pointer"
            >
              <Home className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Live Animated Visual Command Indicators (so novices SEE the 2 controls moving!) */}
        <div
          className="fixed left-3 z-20 pointer-events-none hidden sm:block"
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
          className="fixed right-3 z-20 pointer-events-none hidden sm:block"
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

        {/* Bottom Cinema Narration & Playback Dock */}
        <div
          className="fixed left-3 right-3 z-20 flex justify-center pointer-events-none"
          style={{ bottom: 'max(0.85rem, env(safe-area-inset-bottom))' }}
        >
          <div className="pointer-events-auto w-full max-w-2xl rounded-2xl bg-[#0b121e]/94 border border-white/15 px-4 py-3.5 text-white shadow-2xl space-y-3">
            {/* Clickable 7-Chapter Progress Bar */}
            <div className="grid grid-cols-7 gap-1">
              {NOVICE_DEMO_STEPS.map((st, idx) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onJumpDemoStep(idx)}
                  title={st.title}
                  className="group py-1 cursor-pointer text-left"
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
                  <div
                    className={`hidden sm:block text-[10px] mt-1 truncate ${
                      idx === demoStepIndex ? 'text-sky-300 font-bold' : 'text-slate-400'
                    }`}
                  >
                    {st.shortLabel}
                  </div>
                </button>
              ))}
            </div>

            {/* Active Chapter Subtitle */}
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
                  className="min-h-[42px] px-4 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display font-extrabold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-slate-950 shrink-0" aria-hidden="true" />
                  {isLastDemoStep ? 'À moi d’essayer !' : 'Passer à la pratique'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </>
    );
  }

  // =========================================================================
  // PHASE 3: HYPER-SIMPLE NOVICE PRACTICE MODE (ONLY 2 CONTROLS + GUIDED LAP)
  // =========================================================================
  const speedKmh = telemetry ? Math.round(telemetry.speedKmh) : 0;
  const windArrowDeg = telemetry ? telemetry.trueWindRelDeg + 180 : 90;
  const sailHint =
    !telemetry
      ? 'Écoute'
      : telemetry.sailFlow === 'optimal'
        ? 'Voile optimale'
        : telemetry.sailFlow === 'faseye'
          ? 'Tire l’écoute (Border)'
          : 'Relâche un peu';

  const sailHintColor =
    !telemetry
      ? 'text-slate-300'
      : telemetry.sailFlow === 'optimal'
        ? 'text-emerald-300'
        : telemetry.sailFlow === 'faseye'
          ? 'text-sky-300'
          : 'text-amber-300';

  return (
    <>
      {/* Ultra-Simple Top Strip */}
      <header
        className="fixed left-2.5 right-2.5 z-20 flex items-center justify-between gap-2 pointer-events-none"
        style={{ top: 'max(0.55rem, env(safe-area-inset-top))' }}
      >
        {/* Essential Speed + Wind Arrow + Sail Feedback */}
        <div className="pointer-events-auto flex items-center gap-3 bg-[#0b121e]/90 border border-white/14 rounded-2xl px-3.5 py-2 text-white">
          <div className="flex items-baseline gap-1">
            <span className="font-display text-2xl font-bold tabular-nums leading-none">
              {speedKmh}
            </span>
            <span className="text-[11px] font-semibold text-slate-300">km/h</span>
          </div>

          <div className="w-px h-6 bg-white/15" aria-hidden="true" />

          <div className="flex items-center gap-2">
            <span
              className="w-7 h-7 rounded-full bg-sky-500/22 border border-sky-300/55 flex items-center justify-center shrink-0"
              title="Direction du vent"
            >
              <Navigation
                className="w-4 h-4 text-sky-200 fill-sky-300/35 transition-transform duration-150"
                style={{ transform: `rotate(${windArrowDeg}deg)` }}
                aria-hidden="true"
              />
            </span>
            <div className="leading-tight">
              <div className="font-mono-tabular text-xs font-bold text-sky-200">
                {telemetry ? Math.round(telemetry.trueWindKts) : 15} nds
              </div>
              <div className={`text-[11px] font-semibold ${sailHintColor}`}>{sailHint}</div>
            </div>
          </div>
        </div>

        {/* Simple Actions: Replay Demo, Vectors Toggle, Reset, Voice, Home */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={onStartDemo}
            className="min-h-[44px] px-3 rounded-2xl bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5 fill-emerald-200 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Revoir démo</span>
            <span className="sm:hidden">Démo</span>
          </button>

          <button
            type="button"
            onClick={onToggleSailVectors}
            title="Afficher ou masquer les vecteurs sur la voile"
            className={`hidden md:flex min-h-[44px] px-3 rounded-2xl border text-xs font-bold items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              showSailVectors
                ? 'bg-sky-500/20 border-sky-400/45 text-sky-200'
                : 'bg-[#0b121e]/90 border-white/14 text-slate-300'
            }`}
          >
            <Wind className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Vecteurs voile
          </button>

          <button
            type="button"
            onClick={() => {
              setDismissedVictory(false);
              onResetPractice();
            }}
            aria-label="Recommencer au départ"
            title="Recommencer au départ"
            className="min-h-[44px] min-w-[44px] rounded-2xl bg-[#0b121e]/90 border border-white/14 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenSpotify}
            aria-label="Ouvrir la musique Spotify"
            title="Musique Spotify (Spin Doctors & playlists)"
            className={`min-h-[44px] min-w-[44px] rounded-2xl border flex items-center justify-center cursor-pointer ${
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
            className="min-h-[44px] min-w-[44px] rounded-2xl bg-[#0b121e]/90 border border-white/14 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            {voiceMuted ? (
              <VolumeX className="w-4 h-4 text-slate-400" aria-hidden="true" />
            ) : (
              <Volume2 className="w-4 h-4 text-emerald-300" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenIntro}
            aria-label="Accueil Découverte"
            title="Accueil et changement de version"
            className="min-h-[44px] min-w-[44px] rounded-2xl bg-[#0b121e]/90 border border-white/14 text-sky-200 flex items-center justify-center cursor-pointer"
          >
            <Home className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Guided 1st-Lap Coach Banner (compact, unobstructed center!) */}
      {practiceStage !== 'completed' && (
        <div
          className="fixed left-3 right-3 z-15 flex justify-center pointer-events-none"
          style={{ top: 'max(4.2rem, calc(env(safe-area-inset-top) + 3.6rem))' }}
        >
          <div className="w-full max-w-md rounded-2xl bg-[#0b121e]/88 border border-sky-400/35 px-3.5 py-2 text-center shadow-lg">
            <div className="text-xs font-display font-bold text-sky-300">
              {currentPracticeSpec.title}
            </div>
            <p className="text-[11px] sm:text-xs text-slate-100 mt-0.5 leading-snug">
              {currentPracticeSpec.instruction}
            </p>
          </div>
        </div>
      )}

      {/* First Virtual Lap Victory Modal (Jérôme's closing message!) */}
      {practiceStage === 'completed' && !dismissedVictory && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#070d17]/68 pointer-events-auto">
          <div className="w-full max-w-md rounded-3xl bg-[#0b1322] border border-emerald-400/45 p-6 text-center text-white shadow-2xl space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-400/45 text-emerald-300 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-display text-xl font-bold text-white">
                Premier tour de char à voile virtuel réussi !
              </h2>
              <p className="text-sm text-slate-200 leading-relaxed">
                Ça y est, vous avez effectué votre premier tour de char à voile virtuel ! Maintenant,
                on vous attend sur la plage de Lestrevet pour les vraies sensations.
              </p>
            </div>
            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => setDismissedVictory(true)}
                className="w-full min-h-[48px] rounded-2xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display font-extrabold text-sm cursor-pointer"
              >
                Continuer à rouler sur la plage
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDismissedVictory(false);
                    onResetPractice();
                  }}
                  className="min-h-[44px] rounded-xl bg-slate-900 border border-white/14 text-xs font-bold text-white cursor-pointer"
                >
                  Refaire le tour
                </button>
                <button
                  type="button"
                  onClick={() => onSwitchUiMode('mobile')}
                  className="min-h-[44px] rounded-xl bg-slate-900 border border-white/14 text-xs font-bold text-sky-300 cursor-pointer"
                >
                  Version complète
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Capsize Recovery */}
      {telemetry?.capsized && (
        <div className="fixed inset-x-0 top-32 z-20 flex justify-center px-4 pointer-events-none">
          <button
            type="button"
            onClick={onResetPractice}
            className="pointer-events-auto min-h-[48px] px-5 rounded-2xl bg-amber-400 text-slate-950 font-display font-bold text-sm flex items-center gap-2 shadow-xl cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            Redresser le char
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* COMMAND 1 (Bottom-Left): DIRECTION (Gauche / Droite)              */}
      {/* ================================================================= */}
      <div
        className="fixed left-3 z-20 pointer-events-auto select-none touch-none space-y-1.5"
        style={{ bottom: 'max(1rem, env(safe-area-inset-bottom))' }}
      >
        <div className="text-[11px] font-bold text-slate-200 px-1 flex items-center justify-between">
          <span>1. Direction</span>
          <span className="hidden md:inline text-[10px] font-medium text-slate-400">← / →</span>
        </div>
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
          className="relative w-[188px] sm:w-[228px] h-[66px] rounded-2xl bg-[#0b121e]/88 border border-white/20 flex items-center justify-between px-3 cursor-ew-resize"
        >
          <ChevronLeft className="w-5 h-5 text-sky-300 shrink-0" aria-hidden="true" />
          <span className="text-[11px] font-semibold text-slate-300 pointer-events-none">
            Gauche · Droite
          </span>
          <ChevronRight className="w-5 h-5 text-sky-300 shrink-0" aria-hidden="true" />

          <div
            className="absolute left-1/2 top-2 bottom-2 w-px bg-white/18 pointer-events-none"
            aria-hidden="true"
          />

          <div
            className="absolute top-1/2 w-11 h-11 -mt-[22px] -ml-[22px] rounded-xl bg-sky-400 border-2 border-white shadow-lg pointer-events-none"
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
        className="fixed right-3 z-20 flex flex-col items-end gap-1.5 pointer-events-auto select-none touch-none"
        style={{ bottom: 'max(1rem, env(safe-area-inset-bottom))' }}
      >
        <div className="text-[11px] font-bold text-slate-200 px-1 flex items-center gap-2">
          <span className="hidden md:inline text-[10px] font-medium text-slate-400">↑ / ↓</span>
          <span>2. Écoute (corde)</span>
        </div>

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
          className={`relative w-[84px] h-[204px] rounded-2xl bg-[#0b121e]/90 border flex flex-col items-center justify-between py-2.5 touch-none cursor-ns-resize ${
            sheetDragging ? 'border-orange-400' : 'border-white/20'
          }`}
        >
          <span className="text-[10px] font-bold text-sky-300 pointer-events-none">Relâcher</span>

          <div className="relative w-3.5 flex-1 my-1.5 rounded-full bg-slate-800 overflow-hidden pointer-events-none">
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

          <span className="text-[10px] font-bold text-orange-300 pointer-events-none">Border</span>

          <div
            className={`absolute left-1/2 -ml-7 w-14 h-9 -mt-[18px] rounded-xl bg-orange-500 border-2 border-white shadow-lg flex items-center justify-center pointer-events-none ${
              sheetDragging ? 'scale-105' : 'transition-[top] duration-75'
            }`}
            style={{
              top: `${14 + displaySheetTrim * 72}%`,
            }}
          >
            <span className="font-mono-tabular text-[11px] font-extrabold text-white">
              {Math.round(displaySheetTrim * 100)}%
            </span>
          </div>
        </div>
      </div>
    </>
  );
};
