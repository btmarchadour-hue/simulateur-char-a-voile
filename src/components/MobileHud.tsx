import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Home,
  MapPin,
  Menu,
  Monitor,
  Music,
  Navigation,
  Palette,
  RotateCcw,
  Sliders,
  Smartphone,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Waves,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import {
  GYRO_SENSITIVITY_SPECS,
  type GyroSensitivityPreset,
  type GyroStatus,
  type MobileControlMode,
} from '../sim/mobileMotion';
import type {
  CameraMode,
  CourseMark,
  SimTelemetry,
  SpeedUnit,
} from '../sim/types';
import { useViewportLayout } from '../sim/useViewportLayout';
import { CourseMiniTrack, type MiniTrackRacer } from './CourseMiniTrack';
import { formatChrono } from './RaceChronoOverlay';

interface MobileHudProps {
  telemetry: SimTelemetry;
  speedUnit: SpeedUnit;
  spotName: string;
  cameraMode: CameraMode;
  soundEnabled: boolean;
  showWindField: boolean;
  showSailVectors: boolean;
  controlMode: MobileControlMode;
  gyroStatus: GyroStatus;
  gyroSteer: number;
  gyroSensitivity: GyroSensitivityPreset;
  gyroInvertSteer: boolean;
  onChangeControlMode: (mode: MobileControlMode) => void;
  onActivateGyro: () => void;
  onCalibrateGyro: () => void;
  onChangeGyroSensitivity: (preset: GyroSensitivityPreset) => void;
  onToggleGyroInvert: () => void;
  onTouchSteer: (steer: number | null) => void;
  onSheetChange: (trim: number | null) => void;
  onToggleAssistSheet: () => void;
  onCycleCamera: () => void;
  onResetPosition: () => void;
  onRightYacht?: () => void;
  onToggleSound: () => void;
  onToggleWindField: () => void;
  onToggleSailVectors: () => void;
  spotifyActive: boolean;
  onOpenSpotify: () => void;
  onOpenSpots: () => void;
  onOpenGarage: () => void;
  onOpenWelcome: () => void;
  onSwitchToPc: () => void;
  onSwitchToNovice: () => void;
  multiplayerRoomCode: string | null;
  multiplayerCount: number;
  onOpenRaceLobby: () => void;
  onOpenLeaderboard: () => void;
  onStartSpeedRun30: () => void;
  speedRunActive?: boolean;
  courseMarks: CourseMark[];
  nextMarkIndex: number;
  hullColor: string;
  remoteRacers?: MiniTrackRacer[];
}

const CONTROL_LABELS: Record<MobileControlMode, string> = {
  gyro_full: 'Gyro complet',
  gyro_steer: 'Gyro + Pouce',
  touch: 'Tactile',
};

export const MobileHud: React.FC<MobileHudProps> = ({
  telemetry,
  speedUnit,
  spotName,
  cameraMode,
  soundEnabled,
  showWindField,
  showSailVectors,
  controlMode,
  gyroStatus,
  gyroSteer,
  gyroSensitivity,
  gyroInvertSteer,
  onChangeControlMode,
  onActivateGyro,
  onCalibrateGyro,
  onChangeGyroSensitivity,
  onToggleGyroInvert,
  onTouchSteer,
  onSheetChange,
  onToggleAssistSheet,
  onCycleCamera,
  onResetPosition,
  onRightYacht,
  onToggleSound,
  onToggleWindField,
  onToggleSailVectors,
  spotifyActive,
  onOpenSpotify,
  onOpenSpots,
  onOpenGarage,
  onOpenWelcome,
  onSwitchToPc,
  onSwitchToNovice,
  multiplayerRoomCode,
  multiplayerCount,
  onOpenRaceLobby,
  onOpenLeaderboard,
  onStartSpeedRun30,
  speedRunActive = false,
  courseMarks,
  nextMarkIndex,
  hullColor,
  remoteRacers,
}) => {
  const { isShortLandscape, isNarrowPortrait } = useViewportLayout();
  const [menuOpen, setMenuOpen] = useState(false);
  const [zeroFlash, setZeroFlash] = useState(false);
  const [touchSteerVal, setTouchSteerVal] = useState<number | null>(null);
  const [touchSheetVal, setTouchSheetVal] = useState<number | null>(null);
  const [sheetDragging, setSheetDragging] = useState(false);
  const steerTrackRef = useRef<HTMLDivElement | null>(null);
  const sheetTrackRef = useRef<HTMLDivElement | null>(null);
  const steerPointerIdRef = useRef<number | null>(null);
  const sheetPointerIdRef = useRef<number | null>(null);
  const sheetGrabOffsetPxRef = useRef<number>(0);
  const sheetReleaseTimerRef = useRef<number>(0);

  const handleQuickZero = () => {
    onCalibrateGyro();
    setZeroFlash(true);
    window.setTimeout(() => setZeroFlash(false), 1200);
  };

  const speedVal = speedUnit === 'kmh' ? telemetry.speedKmh : telemetry.speedKts;
  const speedLabel = speedUnit === 'kmh' ? 'km/h' : 'nds';

  // Signed relative true wind arrow pointing where the wind pushes the yacht
  const windArrowDeg = telemetry.trueWindFromDeg - telemetry.headingDeg + 180;
  const usesGyroSteer = controlMode === 'gyro_full' || controlMode === 'gyro_steer';
  const usesGyroSheet = controlMode === 'gyro_full';
  const displaySteer = touchSteerVal !== null ? touchSteerVal : usesGyroSteer ? gyroSteer : telemetry.steer;
  const displaySheetTrim = touchSheetVal !== null ? touchSheetVal : telemetry.effectiveSheetTrim;

  const flowLabel =
    telemetry.sailFlow === 'optimal'
      ? 'Optimal'
      : telemetry.sailFlow === 'faseye'
        ? 'Border +'
        : 'Choquer -';

  const flowColor =
    telemetry.sailFlow === 'optimal'
      ? 'text-emerald-300'
      : telemetry.sailFlow === 'faseye'
        ? 'text-sky-300'
        : 'text-amber-300';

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

  // Global pointer/blur safety guard so touch steer/sheet sliders can NEVER get stuck
  useEffect(() => {
    const onWinPointerEnd = (e: PointerEvent) => {
      if (steerPointerIdRef.current === e.pointerId) {
        releaseSteer(e.pointerId);
      }
      if (sheetPointerIdRef.current === e.pointerId) {
        releaseSheet(e.pointerId);
      }
    };
    const onWinBlur = () => {
      if (steerPointerIdRef.current !== null) releaseSteer();
      if (sheetPointerIdRef.current !== null) releaseSheet();
    };
    window.addEventListener('pointerup', onWinPointerEnd);
    window.addEventListener('pointercancel', onWinPointerEnd);
    window.addEventListener('blur', onWinBlur);
    return () => {
      window.removeEventListener('pointerup', onWinPointerEnd);
      window.removeEventListener('pointercancel', onWinPointerEnd);
      window.removeEventListener('blur', onWinBlur);
    };
  }, []);

  const computeSheetFromClientY = (clientY: number, grabOffsetPx: number): number | null => {
    const el = sheetTrackRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    // Exact match with handle visual travel: 14% top = Choquer (0), 86% bottom = Border (1)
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
    const currentTrim = touchSheetVal !== null ? touchSheetVal : telemetry.effectiveSheetTrim;
    const handleCenterY = trackTop + currentTrim * trackSpan;
    const diffPx = clientY - handleCenterY;
    // Grabbing near the orange handle attaches with zero jump; tapping far moves directly
    const grabOffset = Math.abs(diffPx) <= 36 ? diffPx : 0;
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

  const headerBtnSize = isShortLandscape ? 'min-h-[38px] min-w-[38px]' : 'min-h-[44px] min-w-[44px]';
  const hideTopHomeOnNarrow =
    isNarrowPortrait && (usesGyroSteer || spotifyActive || Boolean(multiplayerRoomCode));

  return (
    <>
      {/* Ultra-slim Mobile Top Bar (strictly < 12% viewport height, daylight high-contrast, zero blur over WebGL) */}
      <header
        className="fixed z-20 flex items-center justify-between gap-1.5 sm:gap-2 pointer-events-none"
        style={{
          top: isShortLandscape
            ? 'max(0.4rem, env(safe-area-inset-top))'
            : 'max(0.5rem, env(safe-area-inset-top))',
          left: 'max(0.625rem, env(safe-area-inset-left))',
          right: 'max(0.625rem, env(safe-area-inset-right))',
        }}
      >
        {/* Left: Essential Glanceable Speed + Wind Arrow */}
        <div
          className={`pointer-events-auto flex items-center bg-[#0b121e]/88 border border-white/15 rounded-2xl text-white shrink-0 ${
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
              {Math.round(speedVal)}
            </span>
            <span className="text-[10px] sm:text-[11px] font-semibold text-slate-300">
              {speedLabel}
            </span>
          </div>

          <div className="w-px h-5 sm:h-6 bg-white/15" aria-hidden="true" />

          <div className="flex items-center gap-1.5">
            <span
              className={`${
                isShortLandscape ? 'w-6 h-6' : 'w-7 h-7'
              } rounded-full bg-sky-500/25 border border-sky-300/60 flex items-center justify-center shrink-0`}
              title="Sens dans lequel souffle le vent"
            >
              <Navigation
                className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-200 fill-sky-300/35 transition-transform duration-150"
                style={{ transform: `rotate(${windArrowDeg}deg)` }}
                aria-hidden="true"
              />
            </span>
            <div className="leading-tight">
              <div className="font-mono-tabular text-[11px] sm:text-xs font-bold text-sky-200 whitespace-nowrap">
                {Math.round(telemetry.trueWindKts)} nds
              </div>
              <div className={`text-[10px] font-semibold whitespace-nowrap ${flowColor}`}>
                {flowLabel}
              </div>
            </div>
          </div>
        </div>

        {/* Right: Essential Thumb Actions (Gyro/Zero, Camera, Home, Menu) */}
        <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5 shrink-0">
          {usesGyroSteer && (
            <button
              type="button"
              onClick={gyroStatus === 'active' ? handleQuickZero : onActivateGyro}
              className={`${
                isShortLandscape ? 'min-h-[38px] px-2.5' : 'min-h-[44px] px-2.5 sm:px-3'
              } rounded-2xl border text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap active:scale-95 transition-transform ${
                gyroStatus === 'active'
                  ? zeroFlash
                    ? 'bg-emerald-400 border-emerald-300 text-slate-950'
                    : 'bg-emerald-500/22 border-emerald-400/50 text-emerald-200'
                  : 'bg-amber-400 text-slate-950 border-amber-300'
              }`}
              title={
                gyroStatus === 'active'
                  ? 'Recaler la position neutre du téléphone (Zéro)'
                  : 'Activer le gyroscope du téléphone'
              }
            >
              <Crosshair className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {gyroStatus === 'active'
                  ? zeroFlash
                    ? 'Zéro ✓'
                    : 'Zéro'
                  : 'Gyro'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenRaceLobby}
            aria-label="Mode Course Multijoueur"
            className={`${
              multiplayerRoomCode ? 'flex' : 'hidden sm:flex'
            } ${
              isShortLandscape ? 'min-h-[38px] px-2.5' : 'min-h-[44px] px-2.5'
            } rounded-2xl border text-xs font-bold items-center gap-1 cursor-pointer active:scale-95 transition-transform ${
              multiplayerRoomCode
                ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-200'
                : 'bg-[#0b121e]/88 border-white/15 text-emerald-300'
            }`}
          >
            <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="hidden xs:inline">
              {multiplayerRoomCode ? `${multiplayerCount}` : 'Course'}
            </span>
          </button>

          {spotifyActive && (
            <button
              type="button"
              onClick={onOpenSpotify}
              aria-label="Rouvrir le lecteur Spotify"
              title="Lecteur Spotify en cours"
              className={`${headerBtnSize} rounded-2xl bg-[#1DB954]/22 border border-[#1DB954]/60 text-[#1DB954] flex items-center justify-center cursor-pointer active:scale-95 transition-transform`}
            >
              <Music className="w-4 h-4" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={onCycleCamera}
            aria-label={`Changer la vue (${cameraMode})`}
            className={`${headerBtnSize} rounded-2xl bg-[#0b121e]/88 border border-white/15 text-slate-100 flex items-center justify-center cursor-pointer active:scale-95 transition-transform`}
          >
            <Camera className="w-4 h-4" aria-hidden="true" />
          </button>

          {!hideTopHomeOnNarrow && (
            <button
              type="button"
              onClick={onOpenWelcome}
              aria-label="Revenir au menu principal"
              title="Revenir au menu principal"
              className={`${headerBtnSize} rounded-2xl bg-[#0b121e]/88 border border-white/15 text-sky-200 flex items-center justify-center cursor-pointer active:scale-95 transition-transform`}
            >
              <Home className="w-4 h-4" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Ouvrir le menu mobile"
            className={`${headerBtnSize} rounded-2xl bg-[#0b121e]/88 border border-white/15 text-white flex items-center justify-center cursor-pointer active:scale-95 transition-transform`}
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Compact Racing Micro-Track Silhouette (top-left below speed chip — Mario Kart / Trackmania style) */}
      {courseMarks.length > 0 && (
        <div
          className={`fixed z-15 pointer-events-none ${
            isShortLandscape ? 'origin-top-left scale-90' : ''
          }`}
          style={{
            top: isShortLandscape
              ? 'max(3.2rem, calc(env(safe-area-inset-top) + 2.8rem))'
              : 'max(4.1rem, calc(env(safe-area-inset-top) + 3.55rem))',
            left: 'max(0.625rem, env(safe-area-inset-left))',
          }}
        >
          <CourseMiniTrack
            courseMarks={courseMarks}
            nextMarkIndex={nextMarkIndex}
            playerX={telemetry.x}
            playerZ={telemetry.z}
            playerHeadingDeg={telemetry.headingDeg}
            hullColor={hullColor}
            windFromDeg={telemetry.trueWindFromDeg}
            currentLap={telemetry.race.currentLap}
            totalLaps={telemetry.race.totalLaps}
            isTimedRace={telemetry.race.phase === 'running'}
            remoteRacers={remoteRacers}
          />
        </div>
      )}

      {/* Minimal Next-Buoy Direction Indicator (only shown when riding a buoy course & not in Speed 30s; keeps HUD ultra-clean!) */}
      {courseMarks.length > 0 && !telemetry.capsized && !speedRunActive && (() => {
        const target = courseMarks[nextMarkIndex] ?? courseMarks[0];
        if (!target) return null;
        const dx = target.x - telemetry.x;
        const dz = target.z - telemetry.z;
        const distM = Math.round(Math.hypot(dx, dz));
        const bearingDeg = (Math.atan2(dx, -dz) * 180) / Math.PI;
        const relDeg = ((bearingDeg - telemetry.headingDeg + 540) % 360) - 180;
        return (
          <div
            className="fixed left-1/2 -translate-x-1/2 z-10 pointer-events-none"
            style={{
              top: isShortLandscape
                ? 'max(3.2rem, calc(env(safe-area-inset-top) + 2.8rem))'
                : 'max(4.1rem, calc(env(safe-area-inset-top) + 3.55rem))',
            }}
          >
            <div className="inline-flex items-center gap-1.5 rounded-xl bg-[#0b121e]/84 border border-amber-400/35 px-2.5 py-1 text-[11px] font-bold text-amber-100 shadow-md">
              <Navigation
                className="w-3.5 h-3.5 text-amber-300 shrink-0 transition-transform duration-150"
                style={{ transform: `rotate(${relDeg}deg)` }}
                aria-hidden="true"
              />
              <span className="truncate max-w-[105px]">{target.label}</span>
              <span className="font-mono-tabular text-amber-300">{distM}m</span>
              {telemetry.race.phase === 'running' && (
                <span className="font-mono-tabular text-emerald-300 pl-1.5 border-l border-white/15">
                  {formatChrono(telemetry.race.elapsedSec)}
                </span>
              )}
            </div>
          </div>
        );
      })()}

      {/* Proactive Soft-Sand / Water-Edge / Dune Proximity Warning */}
      {!telemetry.capsized && telemetry.hazardAlert.severity !== 'none' && (
        <div
          role="status"
          className="fixed inset-x-0 z-20 flex justify-center px-3 pointer-events-none"
          style={{
            top: isShortLandscape
              ? 'max(3.35rem, calc(env(safe-area-inset-top) + 2.95rem))'
              : 'max(4.45rem, calc(env(safe-area-inset-top) + 3.9rem))',
          }}
        >
          <div
            className={`pointer-events-auto max-w-sm rounded-2xl border px-3 py-2 text-xs shadow-xl flex items-center gap-2 ${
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
            <div className="min-w-0 leading-tight">
              <div className="font-bold truncate">{telemetry.hazardAlert.label}</div>
              <div className="text-[11px] opacity-90">{telemetry.hazardAlert.advice}</div>
            </div>
            {telemetry.surface === 'mer' && (
              <button
                type="button"
                onClick={onRightYacht ?? onResetPosition}
                className="shrink-0 min-h-[34px] px-2.5 rounded-xl bg-sky-400 text-slate-950 font-bold text-[11px] cursor-pointer whitespace-nowrap"
              >
                Redresser
              </button>
            )}
          </div>
        </div>
      )}

      {/* Instant Capsize Recovery CTA (Upright in place OR Return to Start) */}
      {telemetry.capsized && (
        <div
          className="fixed inset-x-0 z-20 flex flex-wrap items-center justify-center gap-2 px-4 pointer-events-none"
          style={{ top: isShortLandscape ? '3.75rem' : '5rem' }}
        >
          <button
            type="button"
            onClick={onRightYacht ?? onResetPosition}
            className="pointer-events-auto min-h-[46px] px-4 rounded-2xl bg-amber-400 text-slate-950 font-display font-bold text-sm flex items-center gap-2 shadow-xl cursor-pointer active:scale-95 transition-transform"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            Redresser ici
          </button>
          <button
            type="button"
            onClick={onResetPosition}
            className="pointer-events-auto min-h-[46px] px-4 rounded-2xl bg-[#0b121e]/92 border border-white/25 text-white font-display font-bold text-sm flex items-center gap-2 shadow-xl cursor-pointer active:scale-95 transition-transform"
          >
            Retour départ
          </button>
        </div>
      )}

      {/* Subtle Sensor Prompt if user chose Gyro on iOS before permission or on device without sensor */}
      {usesGyroSteer &&
        (gyroStatus === 'no_sensor' ||
          gyroStatus === 'needs_permission' ||
          gyroStatus === 'denied') && (
          <div
            className="fixed left-1/2 -translate-x-1/2 z-20 pointer-events-auto px-3 w-full max-w-xs"
            style={{ top: isShortLandscape ? '5.25rem' : '6.6rem' }}
          >
            <button
              type="button"
              onClick={onActivateGyro}
              className="w-full bg-[#0b121e]/94 border border-amber-400/55 rounded-xl px-3 py-2 text-[11px] font-semibold text-amber-200 text-center shadow-lg active:scale-[0.98] transition-transform cursor-pointer"
            >
              {gyroStatus === 'needs_permission'
                ? 'Touche ici ou « Gyro » en haut pour autoriser les capteurs iPhone.'
                : gyroStatus === 'denied'
                  ? 'Capteurs refusés sur iPhone : ferme puis rouvre Safari (ou pilote au doigt ci-dessous).'
                  : 'Capteur gyroscope indisponible — pilote librement au toucher ci-dessous.'}
            </button>
          </div>
        )}

      {/* Bottom-Left Thumb Zone: Steering Pad (always touch-usable + shows live Gyro tilt!) */}
      <div
        className="fixed z-20 pointer-events-auto select-none touch-none"
        style={{
          left: 'max(0.625rem, env(safe-area-inset-left))',
          bottom: isShortLandscape
            ? 'max(0.6rem, env(safe-area-inset-bottom))'
            : 'max(0.9rem, env(safe-area-inset-bottom))',
        }}
      >
        <div
          ref={steerTrackRef}
          role="slider"
          aria-label="Direction gauche droite"
          aria-valuemin={-100}
          aria-valuemax={100}
          aria-valuenow={Math.round(displaySteer * 100)}
          onPointerDown={(e) => {
            e.preventDefault();
            steerPointerIdRef.current = e.pointerId;
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // ignore on browsers without pointer capture
            }
            updateSteerFromPointer(e.clientX);
          }}
          onPointerMove={(e) => {
            if (steerPointerIdRef.current === e.pointerId) {
              updateSteerFromPointer(e.clientX);
            }
          }}
          onPointerUp={(e) => releaseSteer(e.pointerId)}
          onPointerCancel={(e) => releaseSteer(e.pointerId)}
          onLostPointerCapture={(e) => releaseSteer(e.pointerId)}
          className={`relative rounded-2xl bg-[#0b121e]/82 border border-white/18 flex items-center justify-between px-2.5 sm:px-3 cursor-ew-resize ${
            isShortLandscape
              ? 'w-[164px] h-[50px]'
              : isNarrowPortrait
                ? 'w-[170px] h-[58px]'
                : 'w-[176px] sm:w-[210px] h-[62px]'
          }`}
        >
          <ChevronLeft className="w-5 h-5 text-slate-300 shrink-0" aria-hidden="true" />

          <div className="text-center pointer-events-none">
            <div className="text-[10px] font-semibold text-slate-300">
              {usesGyroSteer && gyroStatus === 'active' ? 'Incliner le tél.' : 'Glisser direction'}
            </div>
          </div>

          <ChevronRight className="w-5 h-5 text-slate-300 shrink-0" aria-hidden="true" />

          {/* Center tick */}
          <div
            className="absolute left-1/2 top-2 bottom-2 w-px bg-white/15 pointer-events-none"
            aria-hidden="true"
          />

          {/* Live Steering Puck */}
          <div
            className={`absolute top-1/2 rounded-xl bg-sky-400 border-2 border-white shadow-lg pointer-events-none transition-transform duration-75 ${
              isShortLandscape ? 'w-9 h-9 -mt-[18px] -ml-[18px]' : 'w-10 h-10 -mt-5 -ml-5'
            }`}
            style={{
              left: `${50 + Math.max(-1, Math.min(1, displaySteer)) * 38}%`,
            }}
          />
        </div>
      </div>

      {/* Bottom-Right Thumb Zone: Sail Sheet Control (Side-by-side in short landscape to prevent collision with header!) */}
      <div
        className={`fixed z-20 flex items-end gap-2 pointer-events-auto select-none touch-none ${
          isShortLandscape ? 'flex-row' : 'flex-col'
        }`}
        style={{
          right: 'max(0.625rem, env(safe-area-inset-right))',
          bottom: isShortLandscape
            ? 'max(0.6rem, env(safe-area-inset-bottom))'
            : 'max(0.9rem, env(safe-area-inset-bottom))',
        }}
      >
        <button
          type="button"
          onClick={onToggleAssistSheet}
          className={`min-h-[36px] px-2.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
            telemetry.assistSheet
              ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-200'
              : 'bg-[#0b121e]/84 border-white/15 text-slate-300'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          {telemetry.assistSheet ? 'Voile auto' : 'Voile man.'}
        </button>

        <div
          ref={sheetTrackRef}
          role="slider"
          aria-label="Réglage de l'écoute de voile"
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
              // ignore on browsers without pointer capture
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
          className={`relative rounded-2xl bg-[#0b121e]/86 border flex flex-col items-center justify-between py-2 touch-none cursor-ns-resize ${
            isShortLandscape
              ? 'w-[66px] h-[138px]'
              : isNarrowPortrait
                ? 'w-[70px] h-[170px]'
                : 'w-[72px] h-[192px] py-2.5'
          } ${sheetDragging ? 'border-orange-400/75' : 'border-white/18'}`}
        >
          <span className="text-[9px] font-bold text-sky-300 pointer-events-none">Choquer</span>

          {/* Vertical Sail Fill Bar */}
          <div className="relative w-3 flex-1 my-1.5 rounded-full bg-slate-800 overflow-hidden pointer-events-none">
            <div
              className={`absolute top-0 left-0 right-0 rounded-full ${
                sheetDragging ? '' : 'transition-[height] duration-75'
              } ${
                telemetry.sailFlow === 'optimal'
                  ? 'bg-emerald-400'
                  : telemetry.sailFlow === 'decroche'
                    ? 'bg-amber-400'
                    : 'bg-sky-400'
              }`}
              style={{ height: `${Math.round(displaySheetTrim * 100)}%` }}
            />
          </div>

          <span className="text-[9px] font-bold text-orange-300 pointer-events-none">Border</span>

          {/* Tactile Sheet Handle */}
          <div
            className={`absolute left-1/2 rounded-xl bg-orange-500 border-2 border-white shadow-lg flex items-center justify-center pointer-events-none ${
              isShortLandscape
                ? 'w-12 h-7 -ml-6 -mt-[14px]'
                : 'w-12 h-8 -ml-6 -mt-4'
            } ${sheetDragging ? 'scale-105' : 'transition-[top] duration-75'}`}
            style={{
              top: `${14 + displaySheetTrim * 72}%`,
            }}
          >
            <span className="font-mono-tabular text-[10px] font-extrabold text-white">
              {Math.round(displaySheetTrim * 100)}%
            </span>
          </div>
        </div>

        {!isShortLandscape && usesGyroSheet && gyroStatus === 'active' && !telemetry.assistSheet && (
          <span className="text-[10px] font-semibold text-slate-200 bg-[#0b121e]/85 px-2 py-0.5 rounded-lg border border-white/10">
            Lever tél. = border
          </span>
        )}
      </div>

      {/* Clean Mobile Quick Settings Bottom Sheet (NO backdrop-blur over WebGL) */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/65 flex items-end sm:items-center justify-center p-0 sm:p-4 pointer-events-auto"
          style={{
            paddingLeft: 'env(safe-area-inset-left)',
            paddingRight: 'env(safe-area-inset-right)',
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Menu Version Mobile"
            className="w-full max-w-md bg-[#0b121e] border-t sm:border border-white/15 rounded-t-3xl sm:rounded-3xl p-4 sm:p-5 text-slate-100 max-h-[88dvh] overflow-y-auto"
            style={{
              paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))',
            }}
          >
            <div className="w-10 h-1.5 bg-slate-700 rounded-full mx-auto mb-3 sm:hidden" />

            <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
              <div>
                <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-sky-400" aria-hidden="true" />
                  Version Mobile · {spotName}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Mode actif : {CONTROL_LABELS[controlMode]}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Fermer le menu"
                className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-800 text-slate-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* 1. Pilotage Mode Selector */}
            <div className="mt-4">
              <div className="text-xs font-semibold text-slate-300 mb-2 flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                Pilotage smartphone
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'touch', label: 'Tactile', hint: 'Par défaut' },
                    { id: 'gyro_steer', label: 'Gyro + Pouce', hint: 'Option gyro' },
                    { id: 'gyro_full', label: 'Gyro complet', hint: 'Option gyro' },
                  ] as Array<{ id: MobileControlMode; label: string; hint: string }>
                ).map((opt) => {
                  const active = controlMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        onChangeControlMode(opt.id);
                        if (opt.id !== 'touch') {
                          onActivateGyro();
                        }
                      }}
                      className={`min-h-[54px] px-2 py-2 rounded-xl border text-center cursor-pointer transition-colors ${
                        active
                          ? 'bg-sky-400 text-slate-950 border-sky-300'
                          : 'bg-slate-900 border-white/10 text-slate-200'
                      }`}
                    >
                      <div className="text-xs font-bold leading-tight">{opt.label}</div>
                      <div
                        className={`text-[10px] mt-0.5 ${
                          active ? 'text-slate-900' : 'text-slate-400'
                        }`}
                      >
                        {opt.hint}
                      </div>
                    </button>
                  );
                })}
              </div>

              {usesGyroSteer && (
                <div className="mt-3 space-y-2">
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['doux', 'precis', 'vif'] as GyroSensitivityPreset[]).map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => onChangeGyroSensitivity(preset)}
                        className={`min-h-[42px] rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                          gyroSensitivity === preset
                            ? 'bg-sky-500/22 border-sky-400 text-white'
                            : 'bg-slate-900 border-white/10 text-slate-300'
                        }`}
                      >
                        {GYRO_SENSITIVITY_SPECS[preset].label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={onToggleGyroInvert}
                    className={`w-full min-h-[42px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-between cursor-pointer ${
                      gyroInvertSteer
                        ? 'bg-amber-400/18 border-amber-400/45 text-amber-100'
                        : 'bg-slate-900 border-white/10 text-slate-300'
                    }`}
                  >
                    <span>Sens gauche / droite</span>
                    <span className="font-bold">{gyroInvertSteer ? 'Inversé' : 'Normal'}</span>
                  </button>
                </div>
              )}
            </div>

            {/* 2. Quick Actions Grid */}
            <div className="mt-4 pt-4 border-t border-white/10 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenLeaderboard();
                }}
                className="min-h-[48px] px-3 rounded-xl bg-amber-400/20 border border-amber-400/45 text-xs font-bold text-amber-200 flex items-center gap-2 cursor-pointer"
              >
                <Trophy className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                Classement &amp; Défi
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onStartSpeedRun30();
                }}
                className="min-h-[48px] px-3 rounded-xl bg-sky-500/20 border border-sky-400/45 text-xs font-bold text-sky-200 flex items-center gap-2 cursor-pointer"
              >
                <Zap className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                Run Vitesse 30s
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenRaceLobby();
                }}
                className="col-span-2 min-h-[48px] px-3.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-xs font-bold text-emerald-100 flex items-center justify-between cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
                  {multiplayerRoomCode
                    ? `Course Multijoueur · Salon ${multiplayerRoomCode} (${multiplayerCount})`
                    : 'Mode Course Multijoueur (Créer / Rejoindre)'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenSpots();
                }}
                className="min-h-[46px] px-3 rounded-xl bg-slate-900 border border-white/10 text-xs font-semibold text-white flex items-center gap-2 cursor-pointer"
              >
                <MapPin className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
                Spots &amp; Photo 360°
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenGarage();
                }}
                className="min-h-[46px] px-3 rounded-xl bg-slate-900 border border-white/10 text-xs font-semibold text-white flex items-center gap-2 cursor-pointer"
              >
                <Palette className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                Mon Ludic
              </button>

              <button
                type="button"
                onClick={() => {
                  onResetPosition();
                  setMenuOpen(false);
                }}
                className="min-h-[46px] px-3 rounded-xl bg-slate-900 border border-white/10 text-xs font-semibold text-white flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
                Replacer le char
              </button>

              <button
                type="button"
                onClick={onToggleWindField}
                className={`min-h-[46px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-2 cursor-pointer ${
                  showWindField
                    ? 'bg-emerald-500/18 border-emerald-400/35 text-emerald-200'
                    : 'bg-slate-900 border-white/10 text-slate-300'
                }`}
              >
                <Wind className="w-4 h-4 shrink-0" aria-hidden="true" />
                Flèches de vent 3D
              </button>

              <button
                type="button"
                onClick={onToggleSailVectors}
                className={`min-h-[46px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-2 cursor-pointer ${
                  showSailVectors
                    ? 'bg-sky-500/20 border-sky-400/40 text-sky-200'
                    : 'bg-slate-900 border-white/10 text-slate-300'
                }`}
              >
                <Navigation className="w-4 h-4 shrink-0" aria-hidden="true" />
                Flèches voile
              </button>

              <button
                type="button"
                onClick={onToggleSound}
                className="min-h-[46px] px-3 rounded-xl bg-slate-900 border border-white/10 text-xs font-semibold text-white flex items-center gap-2 cursor-pointer"
              >
                {soundEnabled ? (
                  <Volume2 className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                ) : (
                  <VolumeX className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                )}
                {soundEnabled ? 'Son activé' : 'Activer le son'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenSpotify();
                }}
                className={`col-span-2 min-h-[46px] px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer ${
                  spotifyActive
                    ? 'bg-[#1DB954]/20 border-[#1DB954]/50 text-emerald-200'
                    : 'bg-slate-900 border-white/10 text-white'
                }`}
              >
                <Music className="w-4 h-4 text-[#1DB954] shrink-0" aria-hidden="true" />
                Musique · Spotify
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenWelcome();
                }}
                className="col-span-2 min-h-[46px] px-3 rounded-xl bg-slate-900 border border-white/10 text-xs font-semibold text-white flex items-center justify-center gap-2 cursor-pointer"
              >
                <Home className="w-4 h-4 text-slate-300 shrink-0" aria-hidden="true" />
                Écran d&apos;accueil
              </button>
            </div>

            {/* 3. One-Tap Switch to Découverte (Novices) or Full PC Version */}
            <div className="mt-4 pt-4 border-t border-white/10 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onSwitchToNovice();
                }}
                className="min-h-[46px] px-3 rounded-xl bg-emerald-500/20 border border-emerald-400/45 text-xs font-bold text-emerald-200 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
                Découverte
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onSwitchToPc();
                }}
                className="min-h-[46px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Monitor className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                Version PC
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
