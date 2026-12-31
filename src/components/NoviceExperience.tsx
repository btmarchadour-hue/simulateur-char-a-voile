import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Download,
  Ghost,
  GraduationCap,
  Home,
  MoreHorizontal,
  Music,
  Pause,
  Play,
  QrCode,
  RotateCcw,
  Share2,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Waves,
  Wind,
  X,
} from 'lucide-react';
import { describeRelativeWind, WindVaneGauge } from './WindVaneGauge';
import type { AppUiMode } from '../sim/mobileMotion';
import { downloadClubDiplomaPng } from '../sim/diplomaGenerator';
import {
  NOVICE_APPARENT_WIND_STAGES,
  NOVICE_APPARENT_WIND_TARGET_SEC,
  NOVICE_BEACH_HAZARDS_STAGES,
  NOVICE_CLEAN_START_STAGES,
  NOVICE_DEMO_STEPS,
  NOVICE_GUST_STAGES,
  NOVICE_PARKING_STAGES,
  NOVICE_PRACTICE_STAGES,
  NOVICE_RIGHT_OF_WAY_STAGES,
  NOVICE_SMOOTH_GYBE_STAGES,
  NOVICE_TWO_WHEELS_STAGES,
  NOVICE_TWO_WHEELS_TARGET_SEC,
  NOVICE_UPWIND_TACK_STAGES,
  type NoviceActivityId,
  type NoviceApparentWindStageId,
  type NoviceBeachHazardsStageId,
  type NoviceCleanStartStageId,
  type NoviceFinalCourseHudState,
  type NoviceGustStageId,
  type NoviceParkingStageId,
  type NovicePracticeStageId,
  type NoviceRightOfWayStageId,
  type NoviceSmoothGybeStageId,
  type NoviceTwoWheelsStageId,
  type NoviceUpwindTackStageId,
  type SmoothGybeHudState,
} from '../sim/noviceDemo';
import {
  ALL_SCHOOL_MODULE_IDS,
  classifyPointOfSail,
  computeSchoolPrepStatus,
  countCompletedSchoolModules,
  formatSchoolDurationSec,
  SCHOOL_CATEGORY_LABELS,
  SCHOOL_MODULES,
  SCHOOL_QUIZ_PASS_SCORE,
  SCHOOL_QUIZ_QUESTIONS,
  type SchoolModuleCategory,
  type SchoolModuleId,
  type SchoolProgressState,
} from '../sim/schoolCurriculum';
import type { StageClientState } from '../sim/stageClient';
import type { CameraMode, SimTelemetry } from '../sim/types';
import { useViewportLayout } from '../sim/useViewportLayout';
import { ClubLogo } from './ClubLogo';
import { ClubBookingCard } from './ClubBookingCard';
import { PWAInstallButton } from './PWAInstallButton';
import { SchoolWindLabPanel } from './SchoolWindLabPanel';
import type { SchoolModalAccessMode } from './SchoolStageModal';

export type NovicePhase = 'intro' | 'demo' | 'practice';

type SchoolIntroTab = 'curriculum' | 'passport';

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
  twoWheelsStage: NoviceTwoWheelsStageId;
  twoWheelsHoldSec: number;
  twoWheelsHeelDeg: number;
  parkingStage: NoviceParkingStageId;
  parkingDistM: number;
  parkingFeedback: 'none' | 'short' | 'overshot';
  cleanStartStage: NoviceCleanStartStageId;
  cleanStartStallWarn: boolean;
  upwindTackStage: NoviceUpwindTackStageId;
  upwindTackCount: number;
  upwindDistM: number;
  smoothGybeStage: NoviceSmoothGybeStageId;
  smoothGybeHud: SmoothGybeHudState;
  apparentWindStage: NoviceApparentWindStageId;
  apparentWindHoldSec: number;
  rightOfWayStage: NoviceRightOfWayStageId;
  rightOfWayDistM: number;
  beachHazardsStage: NoviceBeachHazardsStageId;
  beachHazardsDistM: number;
  beachHazardsInSoftSand: boolean;
  finalCourseHud: NoviceFinalCourseHudState;
  showSailVectors: boolean;
  showWindRose: boolean;
  showWindField: boolean;
  cameraMode: CameraMode;
  labWindKts: number;
  labWindFromDeg: number;
  simTimeScale: number;
  schoolProgress: SchoolProgressState;
  stageState: StageClientState;
  spotifyActive: boolean;
  onStartDemo: () => void;
  onStartPractice: (activity?: NoviceActivityId) => void;
  onJumpDemoStep: (index: number) => void;
  onToggleDemoPause: () => void;
  onToggleVoiceMuted: () => void;
  onToggleSailVectors: () => void;
  onToggleWindRose: () => void;
  onToggleWindField: () => void;
  onChangeCamera: (cam: CameraMode) => void;
  onChangeLabWindKts: (kts: number) => void;
  onChangeLabWindFromDeg: (deg: number) => void;
  onChangeSimTimeScale: (scale: number) => void;
  onUpdateStudentName: (name: string) => void;
  onUpdateClubName: (clubName: string) => void;
  onRecordQuizScore: (score: number) => void;
  onOpenStageModal: (mode?: SchoolModalAccessMode) => void;
  onOpenSpotify: () => void;
  onResetPractice: () => void;
  onRightYacht: () => void;
  onTouchSteer: (steer: number | null) => void;
  onSheetChange: (trim: number | null) => void;
  onCompleteWindLab?: () => void;
  onSwitchUiMode: (mode: AppUiMode) => void;
  onOpenIntro: () => void;
  finalCourseGhostEnabled?: boolean;
  onToggleFinalCourseGhost?: () => void;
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
  twoWheelsStage,
  twoWheelsHoldSec,
  twoWheelsHeelDeg,
  parkingStage,
  parkingDistM,
  parkingFeedback,
  cleanStartStage,
  cleanStartStallWarn,
  upwindTackStage,
  upwindTackCount,
  upwindDistM,
  smoothGybeStage,
  smoothGybeHud,
  apparentWindStage,
  apparentWindHoldSec,
  rightOfWayStage,
  rightOfWayDistM,
  beachHazardsStage,
  beachHazardsDistM,
  beachHazardsInSoftSand,
  finalCourseHud,
  showSailVectors,
  showWindRose,
  showWindField,
  cameraMode,
  labWindKts,
  labWindFromDeg,
  simTimeScale,
  schoolProgress,
  stageState,
  spotifyActive,
  onStartDemo,
  onStartPractice,
  onJumpDemoStep,
  onToggleDemoPause,
  onToggleVoiceMuted,
  onToggleSailVectors,
  onToggleWindRose,
  onToggleWindField,
  onChangeCamera,
  onChangeLabWindKts,
  onChangeLabWindFromDeg,
  onChangeSimTimeScale,
  onUpdateStudentName,
  onUpdateClubName,
  onRecordQuizScore,
  onOpenStageModal,
  onOpenSpotify,
  onResetPractice,
  onRightYacht,
  onTouchSteer,
  onSheetChange,
  onCompleteWindLab,
  onSwitchUiMode,
  onOpenIntro,
  finalCourseGhostEnabled = true,
  onToggleFinalCourseGhost,
}) => {
  const { isShortLandscape, isNarrowPortrait, width } = useViewportLayout();
  const isCompactScreen = width < 960;

  const [introTab, setIntroTab] = useState<SchoolIntroTab>('curriculum');
  const [categoryFilter, setCategoryFilter] = useState<'all' | SchoolModuleCategory>('all');
  const [mobileSheetCompact, setMobileSheetCompact] = useState(false);
  const [quizIndex, setQuizIndex] = useState(0);
  const [quizSelectedChoice, setQuizSelectedChoice] = useState<number | null>(null);
  const [quizScore, setQuizScore] = useState(0);
  const [quizFinished, setQuizFinished] = useState(false);
  const [passportCopied, setPassportCopied] = useState(false);

  const [touchSteerVal, setTouchSteerVal] = useState<number | null>(null);
  const [touchSheetVal, setTouchSheetVal] = useState<number | null>(null);
  const [sheetDragging, setSheetDragging] = useState(false);
  const [dismissedVictory, setDismissedVictory] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [atelierPickerOpen, setAtelierPickerOpen] = useState(false);
  const [controlsGuideDismissed, setControlsGuideDismissed] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem('cvbm_novice_keys_dismissed_v1') === '1';
    } catch {
      return false;
    }
  });
  const [labDockOpen, setLabDockOpen] = useState<boolean>(() => !(width < 960 || isShortLandscape));
  const [windLabSessionCompleted, setWindLabSessionCompleted] = useState(false);
  const [windLabResetKey, setWindLabResetKey] = useState(0);

  useEffect(() => {
    if (activity === 'wind_lab') {
      setLabDockOpen(!(isCompactScreen || isShortLandscape));
    }
  }, [activity, isCompactScreen, isShortLandscape]);

  useEffect(() => {
    if (activity === 'wind_lab') {
      setWindLabSessionCompleted(false);
      setDismissedVictory(false);
    }
  }, [activity]);

  const steerTrackRef = useRef<HTMLDivElement | null>(null);
  const sheetTrackRef = useRef<HTMLDivElement | null>(null);
  const steerPointerIdRef = useRef<number | null>(null);
  const sheetPointerIdRef = useRef<number | null>(null);
  const sheetGrabOffsetPxRef = useRef<number>(0);
  const sheetReleaseTimerRef = useRef<number>(0);

  const currentStep = NOVICE_DEMO_STEPS[demoStepIndex] ?? NOVICE_DEMO_STEPS[0];
  const currentPracticeSpec = NOVICE_PRACTICE_STAGES[practiceStage];
  const currentGustSpec = NOVICE_GUST_STAGES[gustStage];
  const currentTwoWheelsSpec = NOVICE_TWO_WHEELS_STAGES[twoWheelsStage];
  const currentParkingSpec = NOVICE_PARKING_STAGES[parkingStage];
  const currentCleanStartSpec = NOVICE_CLEAN_START_STAGES[cleanStartStage];
  const currentUpwindTackSpec = NOVICE_UPWIND_TACK_STAGES[upwindTackStage];
  const currentSmoothGybeSpec = NOVICE_SMOOTH_GYBE_STAGES[smoothGybeStage];
  const currentApparentWindSpec = NOVICE_APPARENT_WIND_STAGES[apparentWindStage];
  const currentRightOfWaySpec = NOVICE_RIGHT_OF_WAY_STAGES[rightOfWayStage];
  const currentBeachHazardsSpec = NOVICE_BEACH_HAZARDS_STAGES[beachHazardsStage];
  const isLastDemoStep = demoStepIndex >= NOVICE_DEMO_STEPS.length - 1;

  // Custom session filtering: when a student joins a programmed stage from Jérôme,
  // filter the curriculum & completion tracking to the exact chosen ateliers & Quiz toggle.
  const isCustomStudentSession = Boolean(
    stageState.role === 'student' &&
      stageState.session?.selectedModules &&
      stageState.session.selectedModules.length > 0,
  );
  const activeModuleIds: SchoolModuleId[] = isCustomStudentSession
    ? (stageState.session!.selectedModules as SchoolModuleId[])
    : ALL_SCHOOL_MODULE_IDS;
  const activeIncludeQuiz: boolean = isCustomStudentSession
    ? stageState.session!.includeQuiz !== false
    : true;
  const activeModules = SCHOOL_MODULES.filter((m) => activeModuleIds.includes(m.id));
  const activePracticeModules = activeModules.filter(
    (m): m is (typeof SCHOOL_MODULES)[number] & { id: NoviceActivityId } => m.id !== 'demo',
  );

  const completedModulesCount = countCompletedSchoolModules(schoolProgress, activeModuleIds);
  const prepStatus = computeSchoolPrepStatus(
    schoolProgress.completedModules,
    schoolProgress.bestQuizScore,
    activeModuleIds,
    activeIncludeQuiz,
  );
  const activeDirectiveMod =
    stageState.role === 'student' && stageState.session?.activeDirective
      ? SCHOOL_MODULES.find((m) => m.id === stageState.session?.activeDirective) ?? null
      : null;

  const handleDownloadMyDiploma = () => {
    downloadClubDiplomaPng({
      studentName: schoolProgress.studentName,
      clubName: stageState.session?.clubName || schoolProgress.clubName,
      groupName: stageState.session?.groupName,
      instructorName: stageState.session?.instructorName,
      completedModules: schoolProgress.completedModules,
      bestQuizScore: schoolProgress.bestQuizScore,
      bestFinalCourseSec: schoolProgress.bestFinalCourseSec,
      selectedModules: activeModuleIds,
      includeQuiz: activeIncludeQuiz,
    });
  };

  const displaySteer =
    touchSteerVal !== null ? touchSteerVal : telemetry ? telemetry.steer : 0;
  const displaySheetTrim =
    touchSheetVal !== null ? touchSheetVal : telemetry ? telemetry.effectiveSheetTrim : 0.3;

  const launchModule = (id: SchoolModuleId) => {
    setDismissedVictory(false);
    if (id === 'demo') {
      onStartDemo();
    } else {
      onStartPractice(id);
    }
  };

  const nextRecommendedModule =
    activeModules.find((m) => !schoolProgress.completedModules[m.id]) ??
    activeModules[0] ??
    SCHOOL_MODULES[0];

  const getNextAfterActivity = (currentId: NoviceActivityId) => {
    const idx = activeModules.findIndex((m) => m.id === currentId);
    if (idx >= 0 && idx + 1 < activeModules.length) {
      return activeModules[idx + 1];
    }
    return null;
  };

  const handleOpenClubMode = () => {
    onSwitchUiMode(isCompactScreen ? 'mobile' : 'pc');
  };

  const handleAnswerQuiz = (choiceIdx: number) => {
    if (quizSelectedChoice !== null) return;
    setQuizSelectedChoice(choiceIdx);
    const q = SCHOOL_QUIZ_QUESTIONS[quizIndex];
    if (q && choiceIdx === q.correctIndex) {
      setQuizScore((s) => s + 1);
    }
  };

  const handleAdvanceQuiz = () => {
    if (quizIndex + 1 < SCHOOL_QUIZ_QUESTIONS.length) {
      setQuizIndex((i) => i + 1);
      setQuizSelectedChoice(null);
    } else {
      setQuizFinished(true);
      onRecordQuizScore(quizScore);
    }
  };

  const handleRestartQuiz = () => {
    setQuizIndex(0);
    setQuizSelectedChoice(null);
    setQuizScore(0);
    setQuizFinished(false);
  };

  const handleSharePassport = async () => {
    const name = schoolProgress.studentName.trim() || 'Pilote stagiaire';
    const quizLine = activeIncludeQuiz
      ? schoolProgress.bestQuizScore !== null
        ? ` · Quiz sécurité : ${schoolProgress.bestQuizScore}/${SCHOOL_QUIZ_QUESTIONS.length}`
        : ' · Quiz sécurité : en cours'
      : '';
    const text = `Carnet de préparation Char à Voile (CVBM Lestrevet) — ${name} · ${completedModulesCount}/${activeModules.length} ateliers validés${quizLine}. Prêt pour la plage !`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Carnet École CVBM', text });
        return;
      }
      await navigator.clipboard?.writeText(text);
      setPassportCopied(true);
      window.setTimeout(() => setPassportCopied(false), 2400);
    } catch {
      // ignore user cancel
    }
  };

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

  // Global safety net so interrupted touches / off-screen drags NEVER leave steering or sheeting stuck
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

  // =========================================================================
  // PHASE 1: FLAGSHIP ÉCOLE & PÉDAGOGIE LANDING (Clean Coastal Layout, Zero Overlap)
  // =========================================================================
  if (phase === 'intro') {
    const activeQuestion = SCHOOL_QUIZ_QUESTIONS[quizIndex];
    const passportReady = prepStatus.isReadyForBeach;
    const isMobilePortrait = isCompactScreen && !isShortLandscape;
    const showCategoryFilter = !isCustomStudentSession && activeModules.length > 5;
    const visibleCategories: SchoolModuleCategory[] =
      showCategoryFilter && categoryFilter !== 'all'
        ? [categoryFilter]
        : (['fondamentaux', 'manoeuvres', 'securite'] as SchoolModuleCategory[]);
    const showFinalTestBlock = !showCategoryFilter || categoryFilter === 'all' || categoryFilter === 'securite';

    const categoryShortLabels: Record<'all' | SchoolModuleCategory, string> = {
      all: 'Tous',
      fondamentaux: 'Bases',
      manoeuvres: 'Manœuvres',
      securite: 'Sécurité',
    };

    const renderCurriculumAndPassportContent = () =>
      introTab === 'curriculum' ? (
        <>
          {/* Programmed Session Banner & Optional Instructor Welcome Note */}
          {isCustomStudentSession && stageState.session && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200/90 space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-emerald-900">
                <span className="truncate">
                  {stageState.session.groupName} · {stageState.session.instructorName}
                </span>
                <span className="font-mono-tabular text-emerald-700 shrink-0">
                  {stageState.session.code}
                </span>
              </div>
              {stageState.session.instructorNote && (
                <p className="text-xs text-emerald-950 leading-relaxed">
                  « {stageState.session.instructorNote} »
                </p>
              )}
              <div className="text-[11px] text-emerald-800 font-medium">
                {activeModules.length} atelier{activeModules.length > 1 ? 's' : ''}
                {activeIncludeQuiz ? ' · Quiz sécurité inclus' : ' · Sans quiz'}
                {stageState.session.scheduledDate ? ` · ${stageState.session.scheduledDate}` : ''}
              </div>
            </div>
          )}

          {/* Active Class Directive Banner when student is connected to an instructor session */}
          {activeDirectiveMod && (
            <div className="p-3.5 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-sky-800">
                  Consigne en direct · {stageState.session?.groupName}
                </div>
                <div className="font-display text-sm font-bold text-slate-950 truncate">
                  {activeDirectiveMod.number}. {activeDirectiveMod.title}
                </div>
              </div>
              <button
                type="button"
                onClick={() => launchModule(activeDirectiveMod.id)}
                className="min-h-[40px] px-3.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer"
              >
                Lancer
              </button>
            </div>
          )}

          {/* Clean Coastal Heading + Honest Preparation Progress */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-bold truncate" style={{ color: prepStatus.sealHex }}>
                  {prepStatus.statusLabel}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular text-slate-600 shrink-0">
                  {completedModulesCount}/{activeModules.length}
                </span>
              </div>
              <span className="font-mono-tabular font-bold text-slate-800 shrink-0">
                {prepStatus.overallPercent}%
              </span>
            </div>

            <h1 className="font-display text-[21px] sm:text-[24px] font-bold tracking-tight text-slate-950 leading-[1.18] [text-wrap:balance]">
              {isCustomStudentSession
                ? `Séance · ${stageState.session?.groupName}`
                : 'Prépare ta séance de char à voile'}
            </h1>

            <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-600 transition-[width] duration-300"
                style={{ width: `${prepStatus.overallPercent}%` }}
              />
            </div>
          </div>

          {/* Single Dominant Focal Card: Next Recommended Atelier */}
          <div className="rounded-2xl bg-white border border-slate-200/90 p-3.5 shadow-[0_2px_10px_rgba(15,23,42,0.04)] space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-sky-700">
                {completedModulesCount === 0
                  ? `Commencer · Atelier ${nextRecommendedModule.number}`
                  : `Prochaine étape · Atelier ${nextRecommendedModule.number}`}
              </span>
              <span className="font-mono-tabular text-slate-500 shrink-0">
                {nextRecommendedModule.durationLabel}
              </span>
            </div>
            <div className="space-y-0.5">
              <div className="font-display text-[16px] font-bold text-slate-950 leading-snug">
                {nextRecommendedModule.title}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                {nextRecommendedModule.subtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => launchModule(nextRecommendedModule.id)}
              className="w-full min-h-[46px] px-4 rounded-xl bg-sky-700 hover:bg-sky-800 active:scale-[0.99] text-white font-display font-bold text-sm flex items-center justify-center gap-2 transition-transform cursor-pointer"
            >
              <Play className="w-4 h-4 fill-white shrink-0" aria-hidden="true" />
              <span>
                {completedModulesCount === 0 ? 'Démarrer le parcours' : 'Continuer l’atelier'}
              </span>
            </button>
          </div>

          {/* Clean 4-Way Category Segmented Control (keeps mobile list effortless to scan) */}
          {showCategoryFilter && (
            <div
              role="tablist"
              aria-label="Filtrer les ateliers par thème"
              className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-200/75"
            >
              {(['all', 'fondamentaux', 'manoeuvres', 'securite'] as const).map((catKey) => {
                const active = categoryFilter === catKey;
                return (
                  <button
                    key={catKey}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setCategoryFilter(catKey)}
                    className={`min-h-[36px] px-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap truncate cursor-pointer ${
                      active
                        ? 'bg-white text-slate-950 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {categoryShortLabels[catKey]}
                  </button>
                );
              })}
            </div>
          )}

          {/* Spacious Tappable Atelier Rows */}
          <div className="space-y-4">
            {visibleCategories.map((cat) => {
              const mods = activeModules.filter((m) => m.category === cat && !m.isFinalTest);
              if (mods.length === 0) return null;
              const catDoneCount = mods.filter((m) => schoolProgress.completedModules[m.id]).length;
              return (
                <div key={cat} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 px-1 text-xs">
                    <span className="font-display font-bold text-slate-700">
                      {SCHOOL_CATEGORY_LABELS[cat]}
                    </span>
                    <span className="font-mono-tabular text-slate-500">
                      {catDoneCount}/{mods.length}
                    </span>
                  </div>

                  <div className="rounded-2xl bg-white border border-slate-200/85 divide-y divide-slate-100 overflow-hidden">
                    {mods.map((mod) => {
                      const done = schoolProgress.completedModules[mod.id];
                      const isNext = nextRecommendedModule.id === mod.id && !done;
                      return (
                        <button
                          key={mod.id}
                          type="button"
                          onClick={() => launchModule(mod.id)}
                          className="w-full min-h-[62px] px-3.5 py-3 text-left flex items-center gap-3 hover:bg-slate-50 active:bg-slate-100/80 transition-colors cursor-pointer"
                        >
                          <span
                            className={`w-9 h-9 rounded-xl font-mono-tabular text-xs font-bold flex items-center justify-center shrink-0 ${
                              done
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : isNext
                                  ? 'bg-sky-50 text-sky-700 border border-sky-200'
                                  : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {done ? (
                              <Check className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
                            ) : (
                              mod.number
                            )}
                          </span>

                          <div className="flex-1 min-w-0">
                            <div className="font-display text-[14px] font-bold text-slate-950 leading-snug truncate">
                              {mod.title}
                            </div>
                            <p className="text-xs text-slate-500 leading-snug line-clamp-1 mt-0.5">
                              {mod.subtitle}
                            </p>
                          </div>

                          <div className="shrink-0 flex items-center gap-1 text-xs">
                            {done ? (
                              <span className="font-bold text-emerald-700 whitespace-nowrap">
                                Validé
                              </span>
                            ) : (
                              <span className="font-medium text-slate-400 whitespace-nowrap">
                                {mod.durationLabel}
                              </span>
                            )}
                            <ChevronRight
                              className="w-4 h-4 text-slate-300 shrink-0"
                              aria-hidden="true"
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {/* Highlighted Test Final (3 bouées · 2 tours) */}
            {showFinalTestBlock &&
              activeModules
                .filter((m) => m.isFinalTest)
                .map((mod) => {
                  const done = schoolProgress.completedModules[mod.id];
                  const bestTime = formatSchoolDurationSec(schoolProgress.bestFinalCourseSec);
                  return (
                    <div key={mod.id} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 px-1 text-xs">
                        <span className="font-display font-bold text-sky-900">
                          Test final avant la plage
                        </span>
                        <span className="font-mono-tabular text-slate-500">
                          {done && schoolProgress.bestFinalCourseSec
                            ? `Chrono ${bestTime}`
                            : '3 bouées · 2 tours'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => launchModule(mod.id)}
                        className={`w-full min-h-[66px] p-3.5 rounded-2xl border text-left flex items-center gap-3 transition-colors cursor-pointer ${
                          done
                            ? 'bg-emerald-50 border-emerald-200 hover:bg-emerald-100/70'
                            : 'bg-sky-50 border-sky-200 hover:bg-sky-100/70'
                        }`}
                      >
                        <span
                          className={`w-9 h-9 rounded-xl font-mono-tabular text-xs font-bold flex items-center justify-center shrink-0 ${
                            done
                              ? 'bg-emerald-600 text-white'
                              : 'bg-sky-700 text-white'
                          }`}
                        >
                          {done ? (
                            <Check className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
                          ) : (
                            mod.number
                          )}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="font-display text-[14px] font-bold text-slate-950 leading-snug truncate">
                            {mod.title}
                          </div>
                          <p className="text-xs text-slate-600 leading-snug line-clamp-1 mt-0.5">
                            {mod.subtitle}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 text-xs font-bold whitespace-nowrap ${
                            done ? 'text-emerald-700' : 'text-sky-800'
                          }`}
                        >
                          {done ? 'Réussi' : 'Lancer'}
                        </span>
                      </button>
                    </div>
                  );
                })}
          </div>

          {/* Quiet 3-Color Sail Reading Legend */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 pt-1 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-sky-600 shrink-0" aria-hidden="true" />
              Bleu : border
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600 shrink-0" aria-hidden="true" />
              Vert : optimal
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-orange-600 shrink-0" aria-hidden="true" />
              Orange : choquer
            </span>
          </div>
        </>
      ) : (
        /* ==================== TAB 2 : CARNET, QUIZ SÉCURITÉ & ATTESTATION ==================== */
        <div className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <span className="font-bold" style={{ color: prepStatus.sealHex }}>
                {prepStatus.statusLabel}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular font-semibold text-slate-700">
                Quiz {schoolProgress.bestQuizScore ?? 0}/{SCHOOL_QUIZ_QUESTIONS.length}
              </span>
            </div>
            <h1 className="font-display text-[21px] sm:text-2xl font-bold tracking-tight text-slate-950 leading-tight [text-wrap:balance]">
              Carnet de préparation
            </h1>
            <p className="text-xs text-slate-600 leading-relaxed">{prepStatus.nextStepHint}</p>
          </div>

          {/* Honest Readiness Summary */}
          <div className={`grid gap-2.5 ${activeIncludeQuiz ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <div
              className={`p-3 rounded-2xl border space-y-0.5 ${
                completedModulesCount === activeModules.length
                  ? 'bg-emerald-50 border-emerald-200'
                  : 'bg-white border-slate-200'
              }`}
            >
              <div className="text-[11px] font-medium text-slate-500">
                {isCustomStudentSession ? 'Ateliers du programme' : 'Ateliers validés'}
              </div>
              <div className="font-mono-tabular text-lg font-bold text-slate-950">
                {completedModulesCount} / {activeModules.length}
              </div>
              {schoolProgress.bestFinalCourseSec && (
                <div className="text-[11px] font-semibold text-emerald-700">
                  3 bouées : {formatSchoolDurationSec(schoolProgress.bestFinalCourseSec)}
                </div>
              )}
            </div>
            {activeIncludeQuiz && (
              <div
                className={`p-3 rounded-2xl border space-y-0.5 ${
                  (schoolProgress.bestQuizScore ?? 0) >= SCHOOL_QUIZ_PASS_SCORE
                    ? 'bg-emerald-50 border-emerald-200'
                    : 'bg-white border-slate-200'
                }`}
              >
                <div className="text-[11px] font-medium text-slate-500">
                  Quiz sécurité (min. {SCHOOL_QUIZ_PASS_SCORE}/{SCHOOL_QUIZ_QUESTIONS.length})
                </div>
                <div className="font-mono-tabular text-lg font-bold text-slate-950">
                  {schoolProgress.bestQuizScore !== null
                    ? `${schoolProgress.bestQuizScore} / ${SCHOOL_QUIZ_QUESTIONS.length}`
                    : 'À passer'}
                </div>
              </div>
            )}
          </div>

          {/* Student & Club Inputs (16px font on mobile prevents iOS Safari auto-zoom) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-600">Prénom de l’élève</span>
              <input
                type="text"
                maxLength={28}
                value={schoolProgress.studentName}
                onChange={(e) => onUpdateStudentName(e.target.value)}
                placeholder="Ex. Camille, Léo…"
                className="w-full min-h-[44px] px-3 rounded-xl bg-white border border-slate-300 focus:border-sky-700 focus:outline-none text-[16px] sm:text-sm font-semibold text-slate-950 placeholder:text-slate-400"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-600">Nom du club</span>
              <input
                type="text"
                maxLength={52}
                value={stageState.session?.clubName || schoolProgress.clubName}
                disabled={Boolean(stageState.session)}
                onChange={(e) => onUpdateClubName(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-white disabled:bg-slate-100 border border-slate-300 focus:border-sky-700 focus:outline-none text-[16px] sm:text-xs font-semibold text-slate-900"
              />
            </label>
          </div>

          {/* Direct Attestation PNG Download + Session Shortcut */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleDownloadMyDiploma}
              title={
                passportReady
                  ? 'Télécharger ton attestation de préparation validée (PNG)'
                  : 'Télécharger un aperçu de ton carnet en cours (PNG)'
              }
              className={`min-h-[44px] px-3 rounded-xl text-white text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                passportReady
                  ? 'bg-emerald-700 hover:bg-emerald-800'
                  : 'bg-sky-700 hover:bg-sky-800'
              }`}
            >
              <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {passportReady ? 'Attestation PNG' : 'Aperçu carnet'}
            </button>
            <button
              type="button"
              onClick={() => onOpenStageModal('student')}
              className="min-h-[44px] px-3 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {stageState.session ? `Séance ${stageState.session.code}` : 'Rejoindre séance'}
            </button>
          </div>

          {/* Interactive 6-Question Safety Quiz */}
          {activeIncludeQuiz && !quizFinished && activeQuestion ? (
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-semibold text-sky-800">
                  Quiz sécurité · {quizIndex + 1}/{SCHOOL_QUIZ_QUESTIONS.length}
                </span>
                <span className="font-mono-tabular font-semibold text-slate-700">
                  Score : {quizScore}/{SCHOOL_QUIZ_QUESTIONS.length}
                </span>
              </div>

              <h2 className="font-display text-base font-bold text-slate-950 leading-snug">
                {activeQuestion.question}
              </h2>

              <div className="space-y-2">
                {activeQuestion.choices.map((choice, idx) => {
                  const answered = quizSelectedChoice !== null;
                  const isSelected = quizSelectedChoice === idx;
                  const isCorrect = idx === activeQuestion.correctIndex;
                  let cls = 'bg-white border-slate-300 text-slate-800 hover:border-sky-600';
                  if (answered && isCorrect) {
                    cls = 'bg-emerald-50 border-emerald-600 text-emerald-950';
                  } else if (answered && isSelected && !isCorrect) {
                    cls = 'bg-rose-50 border-rose-500 text-rose-950';
                  } else if (answered) {
                    cls = 'bg-slate-50 border-slate-200 text-slate-400';
                  }
                  return (
                    <button
                      key={choice}
                      type="button"
                      disabled={answered}
                      onClick={() => handleAnswerQuiz(idx)}
                      className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border text-left text-xs sm:text-[13px] font-semibold leading-snug flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:cursor-default ${cls}`}
                    >
                      <span>{choice}</span>
                      {answered && isCorrect && (
                        <Check className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>

              {quizSelectedChoice !== null && (
                <div className="pt-2 space-y-3">
                  <p className="text-xs text-slate-700 leading-relaxed bg-slate-100 rounded-xl px-3.5 py-2.5">
                    {activeQuestion.explanation}
                  </p>
                  <button
                    type="button"
                    onClick={handleAdvanceQuiz}
                    className="w-full min-h-[44px] rounded-xl bg-sky-700 hover:bg-sky-800 text-white font-display font-bold text-sm cursor-pointer"
                  >
                    {quizIndex + 1 < SCHOOL_QUIZ_QUESTIONS.length
                      ? 'Question suivante'
                      : 'Valider le quiz & voir le bilan'}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="pt-4 border-t border-slate-200 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                    <Award className="w-4 h-4 shrink-0" aria-hidden="true" />
                    {passportReady
                      ? 'Préparation validée · Prêt pour la plage'
                      : 'Bilan de préparation'}
                  </div>
                  <div className="font-display text-lg font-bold text-slate-950">
                    {schoolProgress.studentName.trim() || 'Pilote stagiaire'}
                  </div>
                </div>
                {activeIncludeQuiz && (
                  <div className="text-right font-mono-tabular">
                    <div className="text-xl font-bold text-sky-800">
                      {schoolProgress.bestQuizScore ?? quizScore}/{SCHOOL_QUIZ_QUESTIONS.length}
                    </div>
                    <div className="text-[11px] text-slate-500">Quiz sécurité</div>
                  </div>
                )}
              </div>

              <div className="space-y-1.5 border-t border-slate-200 pt-3">
                {activeModules.map((mod) => {
                  const ok = schoolProgress.completedModules[mod.id];
                  return (
                    <div
                      key={mod.id}
                      className="flex items-center justify-between text-xs py-1 gap-2"
                    >
                      <span className="text-slate-700 font-medium">
                        {mod.number}. {mod.competency}
                      </span>
                      <span
                        className={`font-semibold shrink-0 ${
                          ok ? 'text-emerald-700' : 'text-slate-400'
                        }`}
                      >
                        {ok ? 'Acquis' : 'À faire'}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className={`grid gap-2 ${activeIncludeQuiz ? 'grid-cols-2' : 'grid-cols-1'}`}>
                {activeIncludeQuiz && (
                  <button
                    type="button"
                    onClick={handleRestartQuiz}
                    className="min-h-[44px] px-3 rounded-xl bg-white border border-slate-300 text-slate-800 text-xs font-bold hover:bg-slate-100 cursor-pointer"
                  >
                    Refaire le quiz
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSharePassport}
                  className="min-h-[44px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  {passportCopied ? 'Copié !' : 'Partager résumé'}
                </button>
              </div>

              <ClubBookingCard windKts={telemetry?.trueWindKts} compact />
              <PWAInstallButton className="w-full" />
            </div>
          )}
        </div>
      );

    // -------------------- MOBILE PORTRAIT: Floating Coastal Top Bar + Open 3D Beach Window + Editorial Sheet + Thumb Bottom Nav --------------------
    if (isMobilePortrait) {
      return (
        <div className="fixed inset-0 z-30 pointer-events-none flex flex-col justify-between">
          {/* Lightweight Scrim Top Overlay — Strictly 2 items, zero collisions, 3D sky & beach stay visible */}
          <header
            className="pointer-events-auto shrink-0 bg-gradient-to-b from-slate-950/65 via-slate-950/28 to-transparent px-4 pb-4 flex items-center justify-between gap-3"
            style={{
              paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
            }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <ClubLogo variant="mark" size={30} />
              <span className="font-display text-base font-bold tracking-tight text-white drop-shadow-sm whitespace-nowrap truncate">
                École CVBM
              </span>
            </div>

            <button
              type="button"
              onClick={handleOpenClubMode}
              className="min-h-[40px] px-3.5 rounded-xl bg-white/95 hover:bg-white text-slate-900 text-xs font-bold shadow-sm border border-slate-900/10 whitespace-nowrap shrink-0 active:scale-[0.98] transition-transform cursor-pointer"
            >
              Plage &amp; Club
            </button>
          </header>

          {/* Unobstructed 3D Beach & Yacht Showcase Window (touch passes straight through to 3D orbit) */}
          <div className="flex-1 min-h-0 pointer-events-none" />

          {/* Clean Coastal Bottom Sheet + Anchored 4-Tab Thumb Bar */}
          <section
            aria-label="Programme pédagogique char à voile"
            className={`pointer-events-auto flex flex-col bg-[#f6f8fb] text-slate-900 rounded-t-[28px] border-t border-white shadow-[0_-10px_36px_rgba(15,23,42,0.22)] overflow-hidden transition-[height] duration-200 ${
              mobileSheetCompact
                ? 'h-[34dvh] min-h-[236px]'
                : 'h-[58dvh] min-h-[356px] max-h-[560px]'
            }`}
          >
            {/* Tactile Grab Handle — tap to peek at the full 3D beach or expand sheet */}
            <button
              type="button"
              onClick={() => setMobileSheetCompact((v) => !v)}
              aria-label={mobileSheetCompact ? 'Agrandir le panneau' : 'Voir le char en 3D'}
              className="shrink-0 w-full py-2.5 flex items-center justify-center gap-2 cursor-pointer"
            >
              <span className="w-10 h-1 rounded-full bg-slate-300" aria-hidden="true" />
            </button>

            {/* Scrollable Editorial Body */}
            <div
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y px-4 pt-0.5 pb-5 space-y-4"
              style={{ WebkitOverflowScrolling: 'touch' }}
            >
              {renderCurriculumAndPassportContent()}
            </div>

            {/* 4-Destination Thumb Navigation Bar (zero crowding, 44px+ hitboxes, < 8% sticky cap) */}
            <nav
              aria-label="Navigation École"
              className="shrink-0 grid grid-cols-4 bg-white border-t border-slate-200/90"
              style={{
                paddingBottom: 'max(0.35rem, env(safe-area-inset-bottom))',
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setIntroTab('curriculum');
                  setMobileSheetCompact(false);
                }}
                className={`relative min-h-[54px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                  introTab === 'curriculum' ? 'text-sky-700' : 'text-slate-500'
                }`}
              >
                {introTab === 'curriculum' && (
                  <span
                    className="absolute top-0 left-1/2 -translate-x-1/2 w-7 h-0.5 rounded-full bg-sky-700"
                    aria-hidden="true"
                  />
                )}
                <Compass className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span className="whitespace-nowrap">Parcours</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIntroTab('passport');
                  setMobileSheetCompact(false);
                }}
                className={`relative min-h-[54px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                  introTab === 'passport' ? 'text-sky-700' : 'text-slate-500'
                }`}
              >
                {introTab === 'passport' && (
                  <span
                    className="absolute top-0 left-1/2 -translate-x-1/2 w-7 h-0.5 rounded-full bg-sky-700"
                    aria-hidden="true"
                  />
                )}
                <Award className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span className="whitespace-nowrap">Carnet</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenStageModal('student')}
                className={`relative min-h-[54px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                  stageState.session ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                <QrCode className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span className="whitespace-nowrap">
                  {stageState.session ? stageState.session.code : 'Séance'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onOpenStageModal('admin')}
                className="relative min-h-[54px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-slate-500 hover:text-sky-800 transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span className="whitespace-nowrap">Moniteur</span>
              </button>
            </nav>
          </section>
        </div>
      );
    }

    // -------------------- MOBILE LANDSCAPE: 3D Yacht on Left + Full-Height Right Editorial Dock --------------------
    if (isShortLandscape) {
      return (
        <div className="fixed inset-0 z-30 pointer-events-none flex flex-row justify-between items-stretch">
          {/* Minimal Floating Top-Left Brand + Club Switch over the Unobstructed Left 3D Stage */}
          <div
            className="pointer-events-auto self-start flex items-center gap-2 bg-slate-950/55 backdrop-blur-sm rounded-2xl px-3 py-1.5 border border-white/15"
            style={{
              marginTop: 'max(0.5rem, env(safe-area-inset-top))',
              marginLeft: 'max(0.65rem, env(safe-area-inset-left))',
            }}
          >
            <ClubLogo variant="mark" size={24} />
            <span className="font-display text-xs font-bold text-white whitespace-nowrap">
              École CVBM
            </span>
            <button
              type="button"
              onClick={handleOpenClubMode}
              className="ml-1 min-h-[32px] px-2.5 rounded-lg bg-white text-slate-900 text-[11px] font-bold whitespace-nowrap cursor-pointer"
            >
              Club
            </button>
          </div>

          {/* Right Editorial Dock */}
          <section
            aria-label="Programme pédagogique char à voile"
            className="pointer-events-auto w-[min(420px,56vw)] h-full flex flex-col bg-[#f6f8fb] text-slate-900 border-l border-slate-900/12 shadow-2xl overflow-hidden"
            style={{
              paddingRight: 'env(safe-area-inset-right)',
            }}
          >
            <nav
              aria-label="Navigation École"
              className="shrink-0 grid grid-cols-4 bg-white border-b border-slate-200 px-1.5"
              style={{
                paddingTop: 'max(0.35rem, env(safe-area-inset-top))',
              }}
            >
              <button
                type="button"
                onClick={() => setIntroTab('curriculum')}
                className={`min-h-[40px] text-xs font-bold border-b-2 whitespace-nowrap cursor-pointer ${
                  introTab === 'curriculum'
                    ? 'border-sky-700 text-sky-800'
                    : 'border-transparent text-slate-500'
                }`}
              >
                Parcours
              </button>
              <button
                type="button"
                onClick={() => setIntroTab('passport')}
                className={`min-h-[40px] text-xs font-bold border-b-2 whitespace-nowrap cursor-pointer ${
                  introTab === 'passport'
                    ? 'border-sky-700 text-sky-800'
                    : 'border-transparent text-slate-500'
                }`}
              >
                Carnet
              </button>
              <button
                type="button"
                onClick={() => onOpenStageModal('student')}
                className={`min-h-[40px] text-xs font-bold border-b-2 border-transparent whitespace-nowrap cursor-pointer ${
                  stageState.session ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                {stageState.session ? stageState.session.code : 'Séance'}
              </button>
              <button
                type="button"
                onClick={() => onOpenStageModal('admin')}
                className="min-h-[40px] text-xs font-bold border-b-2 border-transparent text-slate-500 hover:text-sky-800 whitespace-nowrap cursor-pointer"
              >
                Moniteur
              </button>
            </nav>

            <div
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-3 space-y-4"
              style={{ WebkitOverflowScrolling: 'touch' }}
            >
              {renderCurriculumAndPassportContent()}
            </div>
          </section>
        </div>
      );
    }

    // -------------------- DESKTOP: Crisp 3-Zone Editorial Top Bar + Left Sheet over Live 3D Beach --------------------
    return (
      <div className="fixed inset-0 z-30 pointer-events-none flex flex-col">
        <header className="pointer-events-auto shrink-0 bg-[#f8fafc]/96 border-b border-slate-900/10 text-slate-900 flex items-center justify-between gap-8 px-6 py-3">
          {/* Zone 1: Single-line Brand Wordmark */}
          <div className="flex items-center gap-2.5 shrink-0">
            <ClubLogo variant="mark" size={30} />
            <span className="font-display text-lg font-bold tracking-tight text-slate-950 whitespace-nowrap">
              École CVBM
            </span>
          </div>

          {/* Zone 2: 4 Clean Single-Line Navigation Links */}
          <nav aria-label="Navigation École" className="flex items-center gap-6 text-sm font-semibold">
            <button
              type="button"
              onClick={() => setIntroTab('curriculum')}
              className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                introTab === 'curriculum'
                  ? 'border-sky-700 text-slate-950'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              Parcours
            </button>
            <button
              type="button"
              onClick={() => setIntroTab('passport')}
              className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                introTab === 'passport'
                  ? 'border-sky-700 text-slate-950'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              Carnet &amp; Attestation
            </button>
            <button
              type="button"
              onClick={() => onOpenStageModal('student')}
              className={`py-1 whitespace-nowrap shrink-0 border-b-2 border-transparent transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                stageState.session
                  ? 'text-emerald-700 hover:text-emerald-900'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <QrCode className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {stageState.session ? `Séance · ${stageState.session.code}` : 'Rejoindre séance'}
            </button>
            <button
              type="button"
              onClick={() => onOpenStageModal('admin')}
              className="py-1 whitespace-nowrap shrink-0 border-b-2 border-transparent text-slate-500 hover:text-sky-800 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Espace Moniteur
            </button>
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleOpenClubMode}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              Plage &amp; Club
            </button>
          </div>
        </header>

        <div className="flex-1 min-h-0 flex flex-row justify-start items-center px-6 py-5">
          <section
            aria-label="Programme pédagogique char à voile"
            className="pointer-events-auto w-[460px] max-h-full flex flex-col bg-[#f6f8fb]/97 text-slate-900 border border-slate-900/12 rounded-2xl shadow-2xl overflow-hidden"
          >
            <div
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-6 py-5 space-y-5"
              style={{ WebkitOverflowScrolling: 'touch' }}
            >
              {renderCurriculumAndPassportContent()}
            </div>
          </section>

          {/* Subtle Floating 3D Stage Caption on Desktop Right Corner */}
          <div className="fixed right-6 bottom-5 pointer-events-auto flex items-center gap-2 bg-[#f8fafc]/94 border border-slate-900/12 rounded-xl px-3.5 py-2 text-xs text-slate-700 shadow-sm">
            <button
              type="button"
              onClick={onToggleWindRose}
              className={`font-semibold flex items-center gap-1.5 cursor-pointer ${
                showWindRose ? 'text-emerald-800' : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Rose des allures 3D : {showWindRose ? 'Active' : 'Masquée'}
            </button>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span className="text-slate-500">Glisse sur la plage pour tourner autour du char</span>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // PHASE 2: LIVE 3D GUIDED DEMONSTRATION WITH FRENCH VOICE-OVER
  // =========================================================================
  if (phase === 'demo') {
    const speedKmh = telemetry ? Math.round(telemetry.speedKmh) : 0;

    return (
      <>
        {/* Clean Daylight Cinema Strip */}
        <header
          className="fixed z-20 flex items-center justify-between gap-2 pointer-events-none"
          style={{
            top: isShortLandscape
              ? 'max(0.45rem, env(safe-area-inset-top))'
              : 'max(0.65rem, env(safe-area-inset-top))',
            left: 'max(0.75rem, env(safe-area-inset-left))',
            right: 'max(0.75rem, env(safe-area-inset-right))',
          }}
        >
          <div
            className={`pointer-events-auto flex items-center gap-2.5 sm:gap-3 bg-[#f8fafc]/95 border border-slate-900/12 rounded-xl text-slate-900 shadow-sm ${
              isShortLandscape ? 'px-3 py-1.5' : 'px-3.5 py-2'
            }`}
          >
            <span className="text-xs font-bold text-sky-800 whitespace-nowrap">
              Module 01 · {demoStepIndex + 1}/{NOVICE_DEMO_STEPS.length}
            </span>
            <span className="w-px h-4 bg-slate-300" aria-hidden="true" />
            <span className="font-mono-tabular text-xs sm:text-sm font-bold text-slate-950 whitespace-nowrap">
              {speedKmh} km/h
            </span>
            {!isShortLandscape && (
              <span className="hidden md:inline text-xs text-slate-600 whitespace-nowrap">
                · Vent 15 nds · Bleu : border · Vert : optimal · Orange : choquer
              </span>
            )}
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleWindRose}
              className={`${
                isShortLandscape ? 'min-h-[38px] px-2.5' : 'min-h-[42px] px-3'
              } rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-sm ${
                showWindRose
                  ? 'bg-emerald-700 border-emerald-700 text-white'
                  : 'bg-[#f8fafc]/95 border-slate-900/12 text-slate-700'
              }`}
            >
              <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Rose 3D</span>
            </button>

            <button
              type="button"
              onClick={onToggleVoiceMuted}
              aria-label={voiceMuted ? 'Activer la voix off' : 'Couper la voix off'}
              className={`${
                isShortLandscape ? 'min-h-[38px] px-2.5' : 'min-h-[42px] px-3'
              } rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-sm ${
                voiceMuted
                  ? 'bg-[#f8fafc]/95 border-slate-900/12 text-slate-500'
                  : 'bg-sky-700 border-sky-700 text-white'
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
              aria-label="Retour accueil École"
              className={`${
                isShortLandscape ? 'min-h-[38px] min-w-[38px]' : 'min-h-[42px] min-w-[42px]'
              } rounded-xl bg-[#f8fafc]/95 border border-slate-900/12 text-slate-800 flex items-center justify-center cursor-pointer shadow-sm`}
            >
              <Home className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Live Animated Visual Command Indicators (Desktop / Tablet only) */}
        {!isShortLandscape && (
          <>
            <div
              className="fixed left-4 z-20 pointer-events-none hidden md:block"
              style={{ bottom: '11.5rem' }}
            >
              <div
                className={`w-[172px] rounded-xl bg-[#f8fafc]/95 border px-3 py-2 text-slate-900 shadow-md ${
                  currentStep.highlightControl === 'gybe' ||
                  currentStep.highlightControl === 'stop_wind'
                    ? 'border-sky-600'
                    : 'border-slate-900/12'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 mb-1.5">
                  <span>Direction</span>
                  <span className="text-sky-800 font-bold">
                    {demoAutopilotSteer > 0.12
                      ? 'Droite →'
                      : demoAutopilotSteer < -0.12
                        ? '← Gauche'
                        : 'Tout droit'}
                  </span>
                </div>
                <div className="relative h-6 rounded-lg bg-slate-200">
                  <div className="absolute left-1/2 top-1 bottom-1 w-px bg-slate-400" />
                  <div
                    className="absolute top-1/2 -mt-2.5 -ml-2.5 w-5 h-5 rounded-md bg-sky-700 border-2 border-white shadow transition-[left] duration-100"
                    style={{
                      left: `${50 + Math.max(-1, Math.min(1, demoAutopilotSteer)) * 38}%`,
                    }}
                  />
                </div>
              </div>
            </div>

            <div
              className="fixed right-4 z-20 pointer-events-none hidden md:block"
              style={{ bottom: '11.5rem' }}
            >
              <div
                className={`w-[92px] rounded-xl bg-[#f8fafc]/95 border px-2.5 py-2 flex flex-col items-center text-slate-900 shadow-md ${
                  currentStep.highlightControl === 'sheet_open' ||
                  currentStep.highlightControl === 'sheet_pull' ||
                  currentStep.highlightControl === 'gybe' ||
                  currentStep.highlightControl === 'stop_wind'
                    ? 'border-orange-500'
                    : 'border-slate-900/12'
                }`}
              >
                <div className="text-[11px] font-bold text-slate-800 mb-1">Écoute</div>
                <span className="text-[10px] font-semibold text-sky-700">Relâcher</span>
                <div className="relative w-3 h-20 my-1.5 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className="absolute top-0 left-0 right-0 bg-orange-500 rounded-full transition-[height] duration-100"
                    style={{ height: `${Math.round(demoAutopilotSheet * 100)}%` }}
                  />
                </div>
                <span className="text-[10px] font-semibold text-orange-700">Border</span>
                <div className="font-mono-tabular text-xs font-bold text-slate-950 mt-1">
                  {Math.round(demoAutopilotSheet * 100)}%
                </div>
              </div>
            </div>
          </>
        )}

        {/* Bottom Narration & Chapter Playback Dock */}
        <div
          className="fixed z-20 flex justify-center pointer-events-none"
          style={{
            bottom: isShortLandscape
              ? 'max(0.45rem, env(safe-area-inset-bottom))'
              : 'max(0.85rem, env(safe-area-inset-bottom))',
            left: 'max(0.75rem, env(safe-area-inset-left))',
            right: 'max(0.75rem, env(safe-area-inset-right))',
          }}
        >
          <div
            className={`pointer-events-auto w-full max-w-2xl rounded-2xl bg-[#f8fafc]/96 border border-slate-900/14 text-slate-900 shadow-2xl ${
              isShortLandscape ? 'px-3.5 py-2 space-y-1.5' : 'px-4 sm:px-5 py-3.5 space-y-3'
            }`}
          >
            {/* Clickable 7-Chapter Progress Bar */}
            <div className="grid grid-cols-7 gap-1.5">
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
                        ? 'bg-emerald-600'
                        : idx === demoStepIndex
                          ? 'bg-sky-700'
                          : 'bg-slate-200 group-hover:bg-slate-300'
                    }`}
                  />
                  {!isShortLandscape && (
                    <div
                      className={`hidden sm:block text-[10px] mt-1 truncate ${
                        idx === demoStepIndex ? 'text-sky-800 font-bold' : 'text-slate-500'
                      }`}
                    >
                      {st.shortLabel}
                    </div>
                  )}
                </button>
              ))}
            </div>

            {isShortLandscape ? (
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-display text-xs font-bold text-sky-800 truncate">
                    {currentStep.title}
                  </div>
                  <p className="text-[11px] text-slate-700 leading-snug line-clamp-2">
                    {currentStep.caption}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onJumpDemoStep(Math.max(0, demoStepIndex - 1))}
                    disabled={demoStepIndex === 0}
                    aria-label="Étape précédente"
                    className="min-h-[36px] min-w-[36px] rounded-xl bg-white border border-slate-300 text-slate-700 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                  >
                    <SkipBack className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={onToggleDemoPause}
                    aria-label={demoPaused ? 'Reprendre' : 'Pause'}
                    className="min-h-[36px] min-w-[36px] rounded-xl bg-white border border-slate-300 text-slate-900 flex items-center justify-center cursor-pointer"
                  >
                    {demoPaused ? (
                      <Play className="w-3.5 h-3.5 fill-slate-900" aria-hidden="true" />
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
                    className="min-h-[36px] min-w-[36px] rounded-xl bg-white border border-slate-300 text-slate-700 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                  >
                    <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const nextMod = activePracticeModules[0];
                      if (nextMod) launchModule(nextMod.id);
                      else onOpenIntro();
                    }}
                    className="min-h-[36px] px-3 rounded-xl bg-sky-700 hover:bg-sky-800 text-white font-display font-bold text-xs flex items-center gap-1 cursor-pointer whitespace-nowrap ml-1"
                  >
                    <Play className="w-3.5 h-3.5 fill-white shrink-0" aria-hidden="true" />
                    {isLastDemoStep && activePracticeModules[0]
                      ? `Atelier ${activePracticeModules[0].number}`
                      : 'Pratiquer'}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="space-y-1">
                  <div className="font-display text-sm sm:text-base font-bold text-slate-950">
                    {currentStep.title}
                  </div>
                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                    {currentStep.caption}
                  </p>
                  <div className="text-[11px] font-medium text-slate-500">{currentStep.tip}</div>
                </div>

                {/* Live Compact Direction + Écoute Mirror for Mobile Students during Demo */}
                <div className="md:hidden grid grid-cols-2 gap-2 pt-1.5 border-t border-slate-200/80">
                  <div className="rounded-xl bg-white border border-slate-200 px-2.5 py-1.5 space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-semibold text-slate-600">
                      <span>Direction</span>
                      <span className="text-sky-800 font-bold">
                        {demoAutopilotSteer > 0.12
                          ? 'Droite →'
                          : demoAutopilotSteer < -0.12
                            ? '← Gauche'
                            : 'Tout droit'}
                      </span>
                    </div>
                    <div className="relative h-3 rounded-full bg-slate-200">
                      <div className="absolute left-1/2 top-0.5 bottom-0.5 w-px bg-slate-400" />
                      <div
                        className="absolute top-1/2 -mt-2 -ml-2 w-4 h-4 rounded-full bg-sky-700 border-2 border-white shadow transition-[left] duration-100"
                        style={{
                          left: `${50 + Math.max(-1, Math.min(1, demoAutopilotSteer)) * 38}%`,
                        }}
                      />
                    </div>
                  </div>
                  <div className="rounded-xl bg-white border border-slate-200 px-2.5 py-1.5 space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-semibold text-slate-600">
                      <span>Écoute</span>
                      <span className="font-mono-tabular text-orange-700 font-bold">
                        {Math.round(demoAutopilotSheet * 100)}%
                      </span>
                    </div>
                    <div className="relative h-3 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full bg-orange-500 rounded-full transition-[width] duration-100"
                        style={{ width: `${Math.round(demoAutopilotSheet * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onJumpDemoStep(Math.max(0, demoStepIndex - 1))}
                      disabled={demoStepIndex === 0}
                      aria-label="Étape précédente"
                      className="min-h-[42px] min-w-[42px] rounded-xl bg-white border border-slate-300 text-slate-700 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                    >
                      <SkipBack className="w-4 h-4" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={onToggleDemoPause}
                      className="min-h-[42px] px-3.5 rounded-xl bg-white border border-slate-300 text-slate-900 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      {demoPaused ? (
                        <>
                          <Play className="w-4 h-4 fill-slate-900" aria-hidden="true" />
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
                      className="min-h-[42px] min-w-[42px] rounded-xl bg-white border border-slate-300 text-slate-700 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                    >
                      <SkipForward className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    {isLastDemoStep && (
                      <button
                        type="button"
                        onClick={() => onJumpDemoStep(0)}
                        className="min-h-[42px] px-3 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        Revoir
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        const nextMod = activePracticeModules[0];
                        if (nextMod) launchModule(nextMod.id);
                        else onOpenIntro();
                      }}
                      className="min-h-[42px] px-4 rounded-xl bg-sky-700 hover:bg-sky-800 text-white font-display font-bold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-4 h-4 fill-white shrink-0" aria-hidden="true" />
                      {isLastDemoStep && activePracticeModules[0]
                        ? `Passer à l’atelier ${activePracticeModules[0].number}`
                        : 'Passer à la pratique'}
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
  // PHASE 3: SCHOOL PRACTICE DRILLS & MONITOR WIND LAB
  // =========================================================================
  const speedKmh = telemetry ? Math.round(telemetry.speedKmh) : 0;
  const trueWindFrom = telemetry ? telemetry.trueWindFromDeg : labWindFromDeg;
  const headingDeg = telemetry ? telemetry.headingDeg : 0;
  const trueWindRelDeg = trueWindFrom - headingDeg;
  const apparentWindRelDeg = telemetry ? telemetry.apparentWindRelDeg : trueWindRelDeg;
  const absTwa = Math.abs((((trueWindRelDeg) % 360) + 540) % 360 - 180);
  const pointOfSail = classifyPointOfSail(absTwa);
  const windSide = describeRelativeWind(trueWindRelDeg);
  const compactHint = isNarrowPortrait || isShortLandscape;
  const isWindLab = activity === 'wind_lab';

  const sailHint = !telemetry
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

  const sailHintColor = !telemetry
    ? 'text-slate-600'
    : telemetry.sailFlow === 'optimal'
      ? 'text-emerald-700'
      : telemetry.sailFlow === 'faseye'
        ? 'text-sky-700'
        : 'text-orange-700';

  const headerBtnSize = isShortLandscape ? 'min-h-[38px] min-w-[38px]' : 'min-h-[42px] min-w-[42px]';

  return (
    <>
      {/* Crisp Daylight Top Strip */}
      <header
        className="fixed z-20 flex items-center justify-between gap-1.5 sm:gap-2 pointer-events-none"
        style={{
          top: isShortLandscape
            ? 'max(0.4rem, env(safe-area-inset-top))'
            : 'max(0.6rem, env(safe-area-inset-top))',
          left: 'max(0.625rem, env(safe-area-inset-left))',
          right: 'max(0.625rem, env(safe-area-inset-right))',
        }}
      >
        {/* Essential Speed + Wind + Live Point of Sail */}
        <div
          className={`pointer-events-auto flex items-center bg-[#f8fafc]/95 border border-slate-900/12 rounded-xl text-slate-900 shadow-sm shrink-0 ${
            isShortLandscape
              ? 'gap-2 px-2.5 py-1'
              : isNarrowPortrait
                ? 'gap-2 px-2.5 py-1.5'
                : 'gap-3 px-3.5 py-2'
          }`}
        >
          <div className="flex items-baseline gap-1">
            <span
              className={`font-display font-bold tabular-nums leading-none text-slate-950 ${
                isShortLandscape ? 'text-lg' : isNarrowPortrait ? 'text-xl' : 'text-2xl'
              }`}
            >
              {speedKmh}
            </span>
            <span className="text-[10px] sm:text-[11px] font-semibold text-slate-500">km/h</span>
          </div>

          <div className="w-px h-5 sm:h-6 bg-slate-200" aria-hidden="true" />

          <div className="flex items-center gap-2">
            <WindVaneGauge
              trueWindRelDeg={trueWindRelDeg}
              apparentWindRelDeg={apparentWindRelDeg}
              boomAngleDeg={telemetry?.boomAngleDeg ?? 0}
              theme="light"
              size={isShortLandscape ? 44 : isNarrowPortrait ? 50 : 60}
              title="Flux de vent (char pointé vers le haut) · Flèches bleues : sens du vent réel · Voile en direct · Repère orange : vent apparent"
            />
            <div className="leading-tight">
              <div className="font-mono-tabular text-[11px] sm:text-xs font-bold text-slate-900 whitespace-nowrap flex items-center gap-1.5">
                <span className={windSide.lightColor}>
                  {isNarrowPortrait ? windSide.shortLabel : windSide.label}
                </span>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span>{telemetry ? Math.round(telemetry.trueWindKts) : Math.round(labWindKts)} nds</span>
                {!isNarrowPortrait && (
                  <>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span style={{ color: pointOfSail.accentHex }}>
                      {pointOfSail.shortLabel}
                    </span>
                  </>
                )}
              </div>
              <div className={`text-[10px] sm:text-[11px] font-bold whitespace-nowrap ${sailHintColor}`}>
                {sailHint}
              </div>
            </div>
          </div>
        </div>

        {/* Right Actions */}
        <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5 shrink-0">
          {!isNarrowPortrait && !isWindLab && (
            <button
              type="button"
              onClick={onToggleWindRose}
              title="Afficher la rose des allures 3D au sol"
              className={`${
                isShortLandscape ? 'min-h-[38px] px-2.5' : 'min-h-[42px] px-3'
              } rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-sm ${
                showWindRose
                  ? 'bg-emerald-700 border-emerald-700 text-white'
                  : 'bg-[#f8fafc]/95 border-slate-900/12 text-slate-700'
              }`}
            >
              <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Rose 3D</span>
            </button>
          )}

          {/* Always-accessible Upright button when heeled/capsized/in water/stuck in soft sand or on desktop */}
          {!isWindLab && (
            <button
              type="button"
              onClick={() => {
                setDismissedVictory(false);
                onRightYacht();
              }}
              aria-label="Remettre le char droit ici"
              title="Remettre le char droit ici (sans revenir au départ)"
              className={`${
                telemetry?.capsized ||
                telemetry?.surface === 'mer' ||
                telemetry?.surface === 'sable_mou' ||
                (telemetry && telemetry.hazardAlert.severity !== 'none')
                  ? 'flex bg-amber-500 border-amber-600 text-slate-950'
                  : 'hidden md:flex bg-[#f8fafc]/95 border-slate-900/12 text-slate-800 hover:bg-white'
              } ${
                isShortLandscape ? 'min-h-[38px] px-2.5' : 'min-h-[42px] px-3'
              } rounded-xl border text-xs font-bold items-center gap-1.5 cursor-pointer shadow-sm whitespace-nowrap`}
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Redresser</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setDismissedVictory(false);
              onResetPractice();
            }}
            aria-label="Retour au départ"
            title="Retour au départ de l’atelier"
            className={`${
              isShortLandscape
                ? 'min-h-[38px] px-2.5'
                : isNarrowPortrait
                  ? 'min-h-[42px] min-w-[42px] px-2'
                  : 'min-h-[42px] px-3'
            } rounded-xl bg-[#f8fafc]/95 border border-slate-900/12 text-slate-800 hover:bg-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-sm whitespace-nowrap`}
          >
            <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Départ</span>
          </button>

          {isNarrowPortrait ? (
            <button
              type="button"
              onClick={() => setMoreMenuOpen((v) => !v)}
              aria-label="Options École"
              aria-expanded={moreMenuOpen}
              className={`min-h-[42px] min-w-[42px] rounded-xl border flex items-center justify-center cursor-pointer shadow-sm ${
                moreMenuOpen
                  ? 'bg-sky-700 border-sky-700 text-white'
                  : 'bg-[#f8fafc]/95 border-slate-900/12 text-slate-800'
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
                onClick={onToggleVoiceMuted}
                aria-label={voiceMuted ? 'Activer la voix coach' : 'Couper la voix coach'}
                className={`${headerBtnSize} rounded-xl bg-[#f8fafc]/95 border border-slate-900/12 flex items-center justify-center cursor-pointer shadow-sm`}
              >
                {voiceMuted ? (
                  <VolumeX className="w-4 h-4 text-slate-400" aria-hidden="true" />
                ) : (
                  <Volume2 className="w-4 h-4 text-sky-700" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={onOpenSpotify}
                aria-label="Ouvrir la musique Spotify"
                title="Musique · Spotify"
                className={`${headerBtnSize} rounded-xl border flex items-center justify-center cursor-pointer shadow-sm ${
                  spotifyActive
                    ? 'bg-emerald-50 border-emerald-600 text-emerald-700'
                    : 'bg-[#f8fafc]/95 border-slate-900/12 text-slate-700'
                }`}
              >
                <Music className="w-4 h-4" aria-hidden="true" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onOpenIntro}
            aria-label="Programme École"
            title="Retour au programme École"
            className={`${
              isShortLandscape ? 'min-h-[38px] px-2.5' : 'min-h-[42px] px-3'
            } rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm whitespace-nowrap`}
          >
            <GraduationCap className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Programme</span>
          </button>
        </div>
      </header>

      {/* Narrow Portrait Quick Options Popover */}
      {isNarrowPortrait && moreMenuOpen && (
        <>
          <div
            className="fixed inset-0 z-25 pointer-events-auto"
            onClick={() => setMoreMenuOpen(false)}
            aria-hidden="true"
          />
          <div
            className="fixed z-30 w-56 rounded-2xl bg-[#f8fafc] border border-slate-900/14 p-2 shadow-2xl space-y-1 pointer-events-auto text-slate-900"
            style={{
              top: 'max(3.85rem, calc(env(safe-area-inset-top) + 3.35rem))',
              right: 'max(0.625rem, env(safe-area-inset-right))',
            }}
          >
            <button
              type="button"
              onClick={() => {
                onToggleWindRose();
                setMoreMenuOpen(false);
              }}
              className="w-full min-h-[44px] px-3 rounded-xl hover:bg-slate-100 text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Compass className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                Rose des allures 3D
              </span>
              <span className={showWindRose ? 'text-emerald-700 font-bold' : 'text-slate-400'}>
                {showWindRose ? 'On' : 'Off'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                onRightYacht();
                setMoreMenuOpen(false);
              }}
              className="w-full min-h-[44px] px-3 rounded-xl hover:bg-amber-50 text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer text-amber-900"
            >
              <span className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0" aria-hidden="true" />
                Remettre le char droit
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                onToggleVoiceMuted();
                setMoreMenuOpen(false);
              }}
              className="w-full min-h-[44px] px-3 rounded-xl hover:bg-slate-100 text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                {voiceMuted ? (
                  <VolumeX className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                ) : (
                  <Volume2 className="w-4 h-4 text-sky-700 shrink-0" aria-hidden="true" />
                )}
                Voix coach
              </span>
              <span className={voiceMuted ? 'text-slate-400' : 'text-sky-700 font-bold'}>
                {voiceMuted ? 'Off' : 'On'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMoreMenuOpen(false);
                onStartDemo();
              }}
              className="w-full min-h-[44px] px-3 rounded-xl hover:bg-slate-100 text-xs font-semibold flex items-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 text-sky-700 shrink-0" aria-hidden="true" />
              Revoir la démonstration
            </button>
            <button
              type="button"
              onClick={() => {
                setMoreMenuOpen(false);
                onOpenSpotify();
              }}
              className="w-full min-h-[44px] px-3 rounded-xl hover:bg-slate-100 text-xs font-semibold flex items-center gap-2 cursor-pointer"
            >
              <Music className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
              Musique · Spotify
            </button>
          </div>
        </>
      )}

      {/* Atelier Switcher & Contextual Pedagogical Guidance (or Monitor Briefing Lab!) */}
      {isWindLab ? (
        <>
          <SchoolWindLabPanel
            telemetry={telemetry}
            windKts={labWindKts}
            windFromDeg={labWindFromDeg}
            timeScale={simTimeScale}
            cameraMode={cameraMode}
            showWindRose={showWindRose}
            showSailVectors={showSailVectors}
            showWindField={showWindField}
            isCompleted={schoolProgress.completedModules.wind_lab}
            sessionCompleted={windLabSessionCompleted}
            resetKey={windLabResetKey}
            onCompleteWindLab={() => {
              onCompleteWindLab?.();
              setWindLabSessionCompleted(true);
              setDismissedVictory(false);
            }}
            onRequestFinishLab={() => {
              setWindLabSessionCompleted(true);
              setDismissedVictory(false);
            }}
            compact={isCompactScreen || isShortLandscape}
            dockOpen={labDockOpen}
            onToggleDock={() => setLabDockOpen((v) => !v)}
            onChangeWindKts={onChangeLabWindKts}
            onChangeWindFromDeg={onChangeLabWindFromDeg}
            onChangeTimeScale={onChangeSimTimeScale}
            onChangeCamera={onChangeCamera}
            onToggleWindRose={onToggleWindRose}
            onToggleSailVectors={onToggleSailVectors}
            onToggleWindField={onToggleWindField}
            onResetLab={() => {
              setWindLabSessionCompleted(false);
              setDismissedVictory(false);
              setWindLabResetKey((k) => k + 1);
              onResetPractice();
            }}
          />

          {/* Clean Editorial Victory / Closing Modal for Wind Lab — identical flow to all other ateliers */}
          {windLabSessionCompleted && !dismissedVictory && (() => {
            const nextAfterLab = getNextAfterActivity('wind_lab');
            return (
              <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-slate-950/45 pointer-events-auto overflow-y-auto">
                <div
                  className={`w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-2xl bg-[#f8fafc] border border-slate-900/14 text-center text-slate-900 shadow-2xl ${
                    isShortLandscape ? 'p-4 space-y-3' : 'p-6 space-y-4'
                  }`}
                >
                  {!isShortLandscape && (
                    <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                      <CheckCircle2 className="w-7 h-7" aria-hidden="true" />
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-emerald-700">
                      Compétence enregistrée au Carnet de Préparation
                    </div>
                    <h2 className="font-display text-lg sm:text-xl font-bold text-slate-950">
                      Labo des allures validé !
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      Bravo ! Tu as observé les 4 allures clés (Travers, Près, Largue et Zone
                      d’arrêt) et vu comment le vent réel et le vent apparent évoluent autour du
                      char.
                    </p>
                  </div>
                  <div className="space-y-2 pt-1">
                    {nextAfterLab ? (
                      <button
                        type="button"
                        onClick={() => launchModule(nextAfterLab.id)}
                        className="w-full min-h-[46px] rounded-xl bg-sky-700 hover:bg-sky-800 text-white font-display font-bold text-sm cursor-pointer px-4"
                      >
                        Atelier suivant · {nextAfterLab.number}. {nextAfterLab.shortTitle}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setIntroTab('passport');
                          onOpenIntro();
                        }}
                        className="w-full min-h-[46px] rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-display font-bold text-sm cursor-pointer px-4"
                      >
                        {activeIncludeQuiz
                          ? 'Passer le Quiz & obtenir mon Attestation'
                          : 'Voir mon Carnet & Attestation'}
                      </button>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setDismissedVictory(true)}
                        className="min-h-[42px] rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
                      >
                        Continuer dans le Labo
                      </button>
                      <button
                        type="button"
                        onClick={onOpenIntro}
                        className="min-h-[42px] rounded-xl bg-white border border-slate-300 text-xs font-bold text-sky-800 hover:bg-slate-100 cursor-pointer"
                      >
                        Retour au programme
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setWindLabSessionCompleted(false);
                        setDismissedVictory(false);
                        setWindLabResetKey((k) => k + 1);
                        onResetPractice();
                      }}
                      className="w-full min-h-[34px] text-[11px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      Recommencer l’objectif du Labo (0/4)
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}
        </>
      ) : (
        (() => {
          const isVictory =
            (activity === 'clean_start' && cleanStartStage === 'completed') ||
            (activity === 'first_lap' && practiceStage === 'completed') ||
            (activity === 'gust_reflex' && gustStage === 'saved') ||
            (activity === 'parking_garage' && parkingStage === 'parked') ||
            (activity === 'upwind_tack' && upwindTackStage === 'completed') ||
            (activity === 'smooth_gybe' && smoothGybeStage === 'completed') ||
            (activity === 'apparent_wind' && apparentWindStage === 'completed') ||
            (activity === 'two_wheels' && twoWheelsStage === 'validated') ||
            (activity === 'right_of_way' && rightOfWayStage === 'completed') ||
            (activity === 'beach_hazards' && beachHazardsStage === 'completed') ||
            (activity === 'final_course' && finalCourseHud.stage === 'completed');

          const isDrillFault =
            (activity === 'gust_reflex' && gustStage === 'capsized') ||
            (activity === 'two_wheels' && twoWheelsStage === 'capsized') ||
            (activity === 'smooth_gybe' && smoothGybeStage === 'capsized') ||
            (activity === 'right_of_way' && rightOfWayStage === 'near_miss') ||
            (activity === 'beach_hazards' && beachHazardsStage === 'zone_fault');

          const isUrgentGust = activity === 'gust_reflex' && gustStage === 'gust_alert';
          const isTwoWheelsWarning =
            activity === 'two_wheels' && twoWheelsStage === 'balancing' && twoWheelsHeelDeg >= 28;
          const isCleanStartWarn = activity === 'clean_start' && cleanStartStallWarn;
          const isSoftSandWarn = activity === 'beach_hazards' && beachHazardsInSoftSand;
          const isGybeWrongWay = activity === 'smooth_gybe' && smoothGybeHud.wrongWayTack;
          const isUrgentBanner =
            isUrgentGust || isTwoWheelsWarning || isCleanStartWarn || isSoftSandWarn || isGybeWrongWay;

          const turnCueLabel =
            finalCourseHud.turnCue === 'left'
              ? '← Gauche'
              : finalCourseHud.turnCue === 'right'
                ? 'Droite →'
                : '↑ Cap bon';

          let bannerTitle = currentPracticeSpec.title;
          let bannerInstruction = currentPracticeSpec.instruction;

          switch (activity) {
            case 'clean_start':
              bannerTitle = isCleanStartWarn
                ? 'Voile trop bordée à l’arrêt !'
                : currentCleanStartSpec.title;
              bannerInstruction = isCleanStartWarn
                ? 'Relâche ton écoute (< 30 %) pour sortir de la zone morte sans bloquer la voile.'
                : currentCleanStartSpec.instruction;
              break;
            case 'first_lap':
              bannerTitle = currentPracticeSpec.title;
              bannerInstruction = currentPracticeSpec.instruction;
              break;
            case 'gust_reflex':
              bannerTitle = currentGustSpec.title;
              bannerInstruction = currentGustSpec.instruction;
              break;
            case 'parking_garage':
              bannerTitle = currentParkingSpec.title;
              bannerInstruction = currentParkingSpec.instruction;
              if (parkingStage !== 'parked') {
                if (parkingFeedback === 'overshot') {
                  bannerInstruction =
                    'Tu as dépassé les 4 plots ! Appuie sur Recommencer et tourne face au vent un peu plus tôt.';
                } else if (parkingFeedback === 'short') {
                  bannerInstruction =
                    'Un peu trop court : repars quelques mètres au travers pour entrer dans le rectangle vert.';
                }
              }
              break;
            case 'upwind_tack':
              bannerTitle = currentUpwindTackSpec.title;
              bannerInstruction = currentUpwindTackSpec.instruction;
              break;
            case 'smooth_gybe': {
              const gybeNum = Math.min(smoothGybeHud.completedCount + 1, smoothGybeHud.totalCount);
              const dirLabel =
                smoothGybeHud.turnSide === 'right' ? 'à droite → dune' : 'à gauche ← dune';
              if (smoothGybeHud.wrongWayTack) {
                bannerTitle = `Empannage ${gybeNum}/${smoothGybeHud.totalCount} · Mauvais côté (virement) !`;
                bannerInstruction =
                  smoothGybeHud.turnSide === 'right'
                    ? 'Tu remontes face au vent ! Tourne à droite côté dune pour passer vent dans le dos.'
                    : 'Tu remontes face au vent ! Tourne à gauche côté dune pour passer vent dans le dos.';
              } else if (smoothGybeStage === 'approach_broad') {
                bannerTitle = `Empannage ${gybeNum}/${smoothGybeHud.totalCount} · Vers ${smoothGybeHud.buoyLabel}`;
                bannerInstruction = `Prends de l’élan vers la bouée puis prépare-toi à contourner large ${dirLabel}.`;
              } else if (smoothGybeStage === 'gybe_through') {
                bannerTitle = `Empannage ${gybeNum}/${smoothGybeHud.totalCount} · Tourne ${dirLabel}`;
                bannerInstruction = smoothGybeHud.sheetOk
                  ? `Écoute OK ! Fais une belle courbe large ${dirLabel} jusqu’au vent dans le dos.`
                  : `Choque un peu l’écoute (≤ 60 %) et tourne large ${dirLabel} dos au vent !`;
              } else {
                bannerTitle = currentSmoothGybeSpec.title;
                bannerInstruction = currentSmoothGybeSpec.instruction;
              }
              break;
            }
            case 'apparent_wind':
              bannerTitle = currentApparentWindSpec.title;
              bannerInstruction = currentApparentWindSpec.instruction;
              break;
            case 'two_wheels':
              bannerTitle = isTwoWheelsWarning
                ? 'Attention : choque légèrement l’écoute !'
                : currentTwoWheelsSpec.title;
              bannerInstruction = isTwoWheelsWarning
                ? 'Le char monte fort : relâche quelques centimètres d’écoute sans tout lâcher pour tenir l’équilibre.'
                : currentTwoWheelsSpec.instruction;
              break;
            case 'right_of_way':
              bannerTitle = currentRightOfWaySpec.title;
              bannerInstruction = currentRightOfWaySpec.instruction;
              break;
            case 'beach_hazards':
              bannerTitle = isSoftSandWarn
                ? 'Sable mou côté dune : tu perds de la vitesse !'
                : currentBeachHazardsSpec.title;
              bannerInstruction = isSoftSandWarn
                ? 'Reviens vers le sable dur au centre de la plage pour garder ton élan.'
                : currentBeachHazardsSpec.instruction;
              break;
            case 'final_course':
              bannerTitle = `Tour ${finalCourseHud.lap}/${finalCourseHud.totalLaps} · ${finalCourseHud.targetLabel}`;
              bannerInstruction = finalCourseHud.legTip;
              break;
          }

          const heelPct = Math.max(0, Math.min(100, (twoWheelsHeelDeg / 45) * 100));
          const holdPct = Math.max(
            0,
            Math.min(100, (twoWheelsHoldSec / NOVICE_TWO_WHEELS_TARGET_SEC) * 100),
          );
          const apparentPct = Math.max(
            0,
            Math.min(100, (apparentWindHoldSec / NOVICE_APPARENT_WIND_TARGET_SEC) * 100),
          );
          const heelZoneLabel =
            twoWheelsHeelDeg < 7
              ? 'À plat'
              : twoWheelsHeelDeg <= 28
                ? 'Équilibre ✓'
                : 'Choque !';

          const victoryCopyMap: Record<
            Exclude<NoviceActivityId, 'wind_lab'>,
            { title: string; body: string }
          > = {
            clean_start: {
              title: currentCleanStartSpec.title,
              body: currentCleanStartSpec.instruction,
            },
            first_lap: {
              title: 'Premier aller-retour validé !',
              body: 'Bravo ! Tu maîtrises le départ voile ouverte, le bordage, l’empannage large et l’arrêt face au vent.',
            },
            gust_reflex: {
              title: 'Réflexe rafale validé !',
              body: 'Excellent réflexe : en relâchant l’écoute dès que la roue lève, tu gardes toujours le contrôle sur la plage.',
            },
            parking_garage: {
              title: 'Arrêt parfait dans le garage !',
              body: 'Char immobilisé entre les 4 plots, nez face au vent et écoute relâchée : validation moniteur 100 % !',
            },
            upwind_tack: {
              title: currentUpwindTackSpec.title,
              body: currentUpwindTackSpec.instruction,
            },
            smooth_gybe: {
              title: currentSmoothGybeSpec.title,
              body: currentSmoothGybeSpec.instruction,
            },
            apparent_wind: {
              title: currentApparentWindSpec.title,
              body: currentApparentWindSpec.instruction,
            },
            two_wheels: {
              title: 'Équilibre sur deux roues validé !',
              body: 'Superbe toucher d’écoute ! Tu as tenu 4 secondes d’équilibre roue au vent levée sans chavirer.',
            },
            right_of_way: {
              title: currentRightOfWaySpec.title,
              body: currentRightOfWaySpec.instruction,
            },
            beach_hazards: {
              title: currentBeachHazardsSpec.title,
              body: currentBeachHazardsSpec.instruction,
            },
            final_course: {
              title: 'Test final 3 bouées (2 tours) réussi !',
              body: `2 tours complets autour des 3 bouées en ${formatSchoolDurationSec(finalCourseHud.elapsedSec)} : tu as enchaîné près, largue et passages de ligne !`,
            },
          };

          const victoryCopy =
            victoryCopyMap[activity as Exclude<NoviceActivityId, 'wind_lab'>] ??
            victoryCopyMap.first_lap;
          const nextAfterThis = getNextAfterActivity(activity);

          const faultTitle =
            activity === 'two_wheels'
              ? currentTwoWheelsSpec.title
              : activity === 'smooth_gybe'
                ? currentSmoothGybeSpec.title
                : activity === 'right_of_way'
                  ? currentRightOfWaySpec.title
                  : activity === 'beach_hazards'
                    ? currentBeachHazardsSpec.title
                    : currentGustSpec.title;

          const faultInstruction =
            activity === 'two_wheels'
              ? currentTwoWheelsSpec.instruction
              : activity === 'smooth_gybe'
                ? currentSmoothGybeSpec.instruction
                : activity === 'right_of_way'
                  ? currentRightOfWaySpec.instruction
                  : activity === 'beach_hazards'
                    ? currentBeachHazardsSpec.instruction
                    : currentGustSpec.instruction;

          return (
            <>
              {!isVictory && !isDrillFault && (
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
                  {/* Compact On-Demand Atelier Switcher (prevents accidental mid-maneuver taps & frees 3D sightlines) */}
                  {(() => {
                    const activeMod = activePracticeModules.find((m) => m.id === activity);
                    return (
                      <div className="relative pointer-events-auto shrink-0">
                        <button
                          type="button"
                          onClick={() => setAtelierPickerOpen((v) => !v)}
                          aria-expanded={atelierPickerOpen}
                          className="min-h-[34px] px-3 py-1 rounded-xl bg-[#f8fafc]/95 border border-slate-900/12 shadow-sm text-[11px] font-bold text-slate-800 hover:bg-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <span className="text-sky-800">
                            {activeMod
                              ? `Atelier ${activeMod.number} · ${activeMod.shortTitle}`
                              : 'Ateliers'}
                          </span>
                          <span className="text-slate-400 font-mono-tabular">
                            ({completedModulesCount}/{activeModules.length})
                          </span>
                          <ChevronDown
                            className={`w-3.5 h-3.5 text-slate-500 transition-transform ${
                              atelierPickerOpen ? 'rotate-180' : ''
                            }`}
                            aria-hidden="true"
                          />
                        </button>

                        {atelierPickerOpen && (
                          <>
                            <div
                              className="fixed inset-0 z-25"
                              onClick={() => setAtelierPickerOpen(false)}
                              aria-hidden="true"
                            />
                            <div className="absolute left-1/2 -translate-x-1/2 top-full mt-1.5 z-30 w-[min(300px,calc(100vw-1.5rem))] max-h-[55dvh] overflow-y-auto rounded-2xl bg-[#f8fafc] border border-slate-900/14 p-1.5 shadow-2xl space-y-0.5">
                              {activePracticeModules.map((item) => {
                                const isCurrent = activity === item.id;
                                const done = schoolProgress.completedModules[item.id];
                                return (
                                  <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => {
                                      setAtelierPickerOpen(false);
                                      launchModule(item.id);
                                    }}
                                    className={`w-full min-h-[40px] px-2.5 py-1.5 rounded-xl text-left text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                      isCurrent
                                        ? 'bg-sky-700 text-white'
                                        : done
                                          ? 'text-emerald-800 hover:bg-emerald-50'
                                          : 'text-slate-700 hover:bg-slate-100'
                                    }`}
                                  >
                                    <span className="truncate">
                                      {item.number}. {item.title}
                                    </span>
                                    {done && (
                                      <Check
                                        className={`w-3.5 h-3.5 shrink-0 ${
                                          isCurrent ? 'text-white' : 'text-emerald-600'
                                        }`}
                                        aria-hidden="true"
                                      />
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })()}

                  {/* Active Coach Guidance Box */}
                  {isShortLandscape ? (
                    <div
                      className={`min-w-0 max-w-md rounded-xl px-3 py-1.5 text-left shadow-md border flex items-center gap-2 ${
                        isUrgentBanner
                          ? 'bg-amber-600 border-amber-700 text-white'
                          : 'bg-[#f8fafc]/95 border-slate-900/12 text-slate-900'
                      }`}
                    >
                      <span
                        className={`text-[11px] font-display font-bold shrink-0 ${
                          isUrgentBanner ? 'text-white' : 'text-sky-800'
                        }`}
                      >
                        {bannerTitle}
                        {activity === 'parking_garage' ? ` · ${parkingDistM} m` : ''}
                        {activity === 'upwind_tack' ? ` · ${upwindDistM} m` : ''}
                        {activity === 'smooth_gybe' ? ` · ${smoothGybeHud.distToBuoyM} m` : ''}
                        {activity === 'right_of_way' ? ` · ${rightOfWayDistM} m` : ''}
                        {activity === 'beach_hazards' ? ` · ${beachHazardsDistM} m` : ''}
                      </span>
                      {activity === 'two_wheels' ? (
                        <span
                          className={`font-mono-tabular text-[11px] font-bold shrink-0 ${
                            isUrgentBanner ? 'text-amber-50' : 'text-emerald-700'
                          }`}
                        >
                          {twoWheelsHeelDeg}° · {twoWheelsHoldSec.toFixed(1)}/
                          {NOVICE_TWO_WHEELS_TARGET_SEC.toFixed(1)}s
                        </span>
                      ) : activity === 'apparent_wind' ? (
                        <span className="font-mono-tabular text-[11px] font-bold text-emerald-700 shrink-0">
                          Vert : {apparentWindHoldSec.toFixed(1)}/
                          {NOVICE_APPARENT_WIND_TARGET_SEC.toFixed(1)}s
                        </span>
                      ) : activity === 'final_course' ? (
                        <span className="font-mono-tabular text-[11px] font-bold text-emerald-700 shrink-0">
                          {finalCourseHud.distM} m · {turnCueLabel} ·{' '}
                          {formatSchoolDurationSec(finalCourseHud.elapsedSec)}
                        </span>
                      ) : (
                        <span
                          className={`text-[11px] truncate ${
                            isUrgentBanner ? 'text-amber-50' : 'text-slate-700'
                          }`}
                        >
                          {bannerInstruction}
                        </span>
                      )}
                    </div>
                  ) : (
                    <div
                      className={`w-full max-w-md rounded-2xl px-4 py-2 text-center shadow-md border ${
                        isUrgentBanner
                          ? 'bg-amber-600 border-amber-700 text-white'
                          : 'bg-[#f8fafc]/95 border-slate-900/12 text-slate-900'
                      }`}
                    >
                      <div
                        className={`text-xs font-display font-bold flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 ${
                          isUrgentBanner ? 'text-white' : 'text-sky-800'
                        }`}
                      >
                        <span>{bannerTitle}</span>
                        {activity === 'parking_garage' && (
                          <span className="font-mono-tabular text-emerald-700">
                            · {parkingDistM} m
                          </span>
                        )}
                        {activity === 'upwind_tack' && (
                          <span className="font-mono-tabular text-emerald-700">
                            · {upwindDistM} m · Virements : {upwindTackCount}
                          </span>
                        )}
                        {activity === 'smooth_gybe' && (
                          <span
                            className={`font-mono-tabular ${
                              isUrgentBanner ? 'text-amber-100' : 'text-emerald-700'
                            }`}
                          >
                            · {smoothGybeHud.distToBuoyM} m · {smoothGybeHud.completedCount}/
                            {smoothGybeHud.totalCount} validés
                          </span>
                        )}
                        {activity === 'right_of_way' && (
                          <span className="font-mono-tabular text-emerald-700">
                            · Arrivée {rightOfWayDistM} m
                          </span>
                        )}
                        {activity === 'beach_hazards' && (
                          <span className="font-mono-tabular text-emerald-700">
                            · Arrivée {beachHazardsDistM} m
                          </span>
                        )}
                        {activity === 'final_course' && (
                          <span className="font-mono-tabular text-emerald-700 inline-flex items-center gap-1.5">
                            <span>
                              · {finalCourseHud.distM} m · {turnCueLabel} ·{' '}
                              {formatSchoolDurationSec(finalCourseHud.elapsedSec)}
                            </span>
                            {onToggleFinalCourseGhost && (
                              <button
                                type="button"
                                onClick={onToggleFinalCourseGhost}
                                className={`pointer-events-auto inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold cursor-pointer border ${
                                  finalCourseGhostEnabled
                                    ? 'bg-sky-600 text-white border-sky-700'
                                    : 'bg-slate-200 text-slate-600 border-slate-300'
                                }`}
                                title="Afficher ou masquer le char fantôme de référence du moniteur"
                              >
                                <Ghost className="w-3 h-3 shrink-0" aria-hidden="true" />
                                {finalCourseGhostEnabled ? 'Fantôme ON' : 'Fantôme OFF'}
                              </button>
                            )}
                          </span>
                        )}
                      </div>
                      <p
                        className={`text-[11px] sm:text-xs mt-0.5 leading-snug ${
                          isUrgentBanner ? 'text-amber-50 font-semibold' : 'text-slate-700'
                        }`}
                      >
                        {bannerInstruction}
                      </p>

                      {/* Integrated 3-Gybe Guided Step Strip */}
                      {activity === 'smooth_gybe' && (
                        <div className="mt-1.5 pt-1.5 border-t border-slate-900/10 flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 text-[10.5px] font-semibold">
                          <span
                            className={
                              smoothGybeStage === 'approach_broad'
                                ? isUrgentBanner
                                  ? 'text-white font-bold'
                                  : 'text-sky-800 font-bold'
                                : isUrgentBanner
                                  ? 'text-amber-100'
                                  : 'text-emerald-700'
                            }
                          >
                            {smoothGybeStage === 'approach_broad' ? '1. Élan' : '✓ 1. Élan'}
                          </span>
                          <span aria-hidden="true" className="opacity-35">→</span>
                          <span
                            className={
                              smoothGybeStage === 'gybe_through'
                                ? isUrgentBanner
                                  ? 'text-white font-bold'
                                  : 'text-sky-800 font-bold'
                                : smoothGybeStage === 'stabilize_exit'
                                  ? 'text-emerald-700'
                                  : isUrgentBanner
                                    ? 'text-amber-100/80'
                                    : 'text-slate-400'
                            }
                          >
                            {smoothGybeStage === 'stabilize_exit'
                              ? '✓ 2. Dos au vent'
                              : smoothGybeStage === 'gybe_through'
                                ? smoothGybeHud.sheetOk
                                  ? '2. Écoute OK · Tourne'
                                  : '2. Choque ≤ 60 % !'
                                : '2. Choquer & Dos au vent'}
                          </span>
                          <span aria-hidden="true" className="opacity-35">→</span>
                          <span
                            className={
                              smoothGybeStage === 'stabilize_exit'
                                ? 'text-sky-800 font-bold'
                                : isUrgentBanner
                                  ? 'text-amber-100/80'
                                  : 'text-slate-400'
                            }
                          >
                            3. Nouveau bord
                          </span>
                        </div>
                      )}

                      {/* Integrated Live Apparent Wind 6.0s Optimal Trim Bar */}
                      {activity === 'apparent_wind' && (
                        <div className="mt-2 pt-2 border-t border-slate-900/10 space-y-1 text-left">
                          <div className="flex items-center justify-between text-[11px] font-mono-tabular font-bold">
                            <span
                              className={
                                telemetry?.sailFlow === 'optimal' && speedKmh >= 18
                                  ? 'text-emerald-700'
                                  : 'text-slate-600'
                              }
                            >
                              {speedKmh < 18
                                ? `Accélère (${speedKmh}/18 km/h)`
                                : telemetry?.sailFlow === 'optimal'
                                  ? 'Écoulement VERT ✓'
                                  : telemetry?.sailFlow === 'faseye'
                                    ? 'Borde un peu +'
                                    : 'Choque un peu -'}
                            </span>
                            <span className="text-sky-800">
                              {apparentWindHoldSec.toFixed(1)} /{' '}
                              {NOVICE_APPARENT_WIND_TARGET_SEC.toFixed(1)} s
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-emerald-600 transition-[width] duration-75"
                              style={{ width: `${apparentPct}%` }}
                            />
                          </div>
                        </div>
                      )}

                      {/* Integrated Live Two-Wheels Balance Gauge (0°–45° + 4.0s hold bar) */}
                      {activity === 'two_wheels' && (
                        <div className="mt-2 pt-2 border-t border-slate-900/10 space-y-1.5 text-left">
                          <div className="flex items-center justify-between text-[11px] font-mono-tabular font-bold">
                            <span
                              className={
                                isUrgentBanner
                                  ? 'text-white'
                                  : twoWheelsHeelDeg >= 7
                                    ? 'text-emerald-700'
                                    : 'text-slate-600'
                              }
                            >
                              Gîte : {twoWheelsHeelDeg}° · {heelZoneLabel}
                            </span>
                            <span className={isUrgentBanner ? 'text-amber-50' : 'text-sky-800'}>
                              Tenue : {twoWheelsHoldSec.toFixed(1)} /{' '}
                              {NOVICE_TWO_WHEELS_TARGET_SEC.toFixed(1)} s
                            </span>
                          </div>

                          <div className="relative h-2.5 rounded-full bg-slate-200 overflow-hidden">
                            <div
                              className="absolute top-0 bottom-0 bg-emerald-500/75"
                              style={{ left: '15.5%', width: '46.7%' }}
                            />
                            <div
                              className="absolute top-0 bottom-0 bg-amber-400/80"
                              style={{ left: '62.2%', width: '17.8%' }}
                            />
                            <div
                              className="absolute top-0 bottom-0 bg-rose-500/80"
                              style={{ left: '80%', width: '20%' }}
                            />
                            <div
                              className="absolute top-0 bottom-0 w-1.5 -ml-[3px] rounded-full bg-slate-950 border border-white transition-[left] duration-75"
                              style={{ left: `${heelPct}%` }}
                            />
                          </div>

                          <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-emerald-600 transition-[width] duration-75"
                              style={{ width: `${holdPct}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Clean Editorial Victory Modal */}
              {isVictory && !dismissedVictory && (
                <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-slate-950/45 pointer-events-auto overflow-y-auto">
                  <div
                    className={`w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-2xl bg-[#f8fafc] border border-slate-900/14 text-center text-slate-900 shadow-2xl ${
                      isShortLandscape ? 'p-4 space-y-3' : 'p-6 space-y-4'
                    }`}
                  >
                    {!isShortLandscape && (
                      <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                        <CheckCircle2 className="w-7 h-7" aria-hidden="true" />
                      </div>
                    )}
                    <div className="space-y-1.5">
                      <div className="text-xs font-semibold text-emerald-700">
                        Compétence enregistrée au Carnet de Préparation
                      </div>
                      <h2 className="font-display text-lg sm:text-xl font-bold text-slate-950">
                        {victoryCopy.title}
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                        {victoryCopy.body}
                      </p>
                    </div>
                    <div className="space-y-2 pt-1">
                      {nextAfterThis ? (
                        <button
                          type="button"
                          onClick={() => launchModule(nextAfterThis.id)}
                          className="w-full min-h-[46px] rounded-xl bg-sky-700 hover:bg-sky-800 text-white font-display font-bold text-sm cursor-pointer px-4"
                        >
                          Atelier suivant · {nextAfterThis.number}. {nextAfterThis.shortTitle}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setIntroTab('passport');
                            onOpenIntro();
                          }}
                          className="w-full min-h-[46px] rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-display font-bold text-sm cursor-pointer px-4"
                        >
                          {activeIncludeQuiz
                            ? 'Passer le Quiz & obtenir mon Attestation'
                            : 'Voir mon Carnet & Attestation'}
                        </button>
                      )}

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setDismissedVictory(false);
                            onResetPractice();
                          }}
                          className="min-h-[42px] rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
                        >
                          Refaire l’atelier
                        </button>
                        <button
                          type="button"
                          onClick={onOpenIntro}
                          className="min-h-[42px] rounded-xl bg-white border border-slate-300 text-xs font-bold text-sky-800 hover:bg-slate-100 cursor-pointer"
                        >
                          Retour au programme
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Safety / Fault Coaching Modal */}
              {isDrillFault && (
                <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-slate-950/45 pointer-events-auto overflow-y-auto">
                  <div
                    className={`w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-2xl bg-[#f8fafc] border border-amber-500/50 text-center text-slate-900 shadow-2xl ${
                      isShortLandscape ? 'p-4 space-y-2.5' : 'p-6 space-y-4'
                    }`}
                  >
                    {!isShortLandscape && (
                      <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
                        <AlertTriangle className="w-7 h-7" aria-hidden="true" />
                      </div>
                    )}
                    <div className="space-y-1">
                      <h2 className="font-display text-lg sm:text-xl font-bold text-slate-950">
                        {faultTitle}
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                        {faultInstruction}
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setDismissedVictory(false);
                          onRightYacht();
                        }}
                        className="w-full min-h-[46px] rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-900 font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <ShieldCheck className="w-4 h-4 text-sky-700" aria-hidden="true" />
                        Redresser ici
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDismissedVictory(false);
                          onResetPractice();
                        }}
                        className="w-full min-h-[46px] rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" aria-hidden="true" />
                        Retour au départ
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Proactive Terrain & Water Proximity Warning Banner (soft sand, bâche, sea edge, dune) */}
              {!isDrillFault &&
                !isVictory &&
                !telemetry?.capsized &&
                telemetry &&
                telemetry.hazardAlert.severity !== 'none' && (
                  <div
                    role="status"
                    className="fixed inset-x-0 z-20 flex justify-center px-3 pointer-events-none"
                    style={{
                      top: isShortLandscape
                        ? 'max(6.2rem, calc(env(safe-area-inset-top) + 5.7rem))'
                        : 'max(8.75rem, calc(env(safe-area-inset-top) + 8.1rem))',
                    }}
                  >
                    <div
                      className={`pointer-events-auto max-w-md rounded-2xl border px-3.5 py-2 text-xs shadow-lg flex items-center gap-2.5 ${
                        telemetry.hazardAlert.kind === 'water' ||
                        telemetry.hazardAlert.kind === 'bache'
                          ? 'bg-sky-950/95 border-sky-400/65 text-sky-50'
                          : 'bg-amber-950/95 border-amber-400/65 text-amber-50'
                      }`}
                    >
                      {telemetry.hazardAlert.kind === 'water' ||
                      telemetry.hazardAlert.kind === 'bache' ? (
                        <Waves className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                      ) : (
                        <AlertTriangle
                          className="w-4 h-4 text-amber-300 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      <div className="min-w-0 leading-tight">
                        <div className="font-bold">{telemetry.hazardAlert.label}</div>
                        <div className="text-[11px] opacity-90">{telemetry.hazardAlert.advice}</div>
                      </div>
                      {telemetry.surface === 'mer' && (
                        <button
                          type="button"
                          onClick={onRightYacht}
                          className="shrink-0 min-h-[34px] px-2.5 rounded-xl bg-sky-400 text-slate-950 font-bold text-[11px] cursor-pointer whitespace-nowrap"
                        >
                          Redresser
                        </button>
                      )}
                    </div>
                  </div>
                )}

              {/* Capsize Recovery Bar (Upright in place OR Return to Start) */}
              {telemetry?.capsized && !isDrillFault && (
                <div
                  className="fixed inset-x-0 z-20 flex flex-wrap items-center justify-center gap-2 px-4 pointer-events-none"
                  style={{ top: isShortLandscape ? '5.75rem' : '9rem' }}
                >
                  <button
                    type="button"
                    onClick={onRightYacht}
                    className="pointer-events-auto min-h-[46px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm flex items-center gap-2 shadow-xl cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                    Redresser ici
                  </button>
                  <button
                    type="button"
                    onClick={onResetPractice}
                    className="pointer-events-auto min-h-[46px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-display font-bold text-sm flex items-center gap-2 shadow-xl cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                    Retour au départ
                  </button>
                </div>
              )}
            </>
          );
        })()
      )}

      {/* ================================================================= */}
      {/* COMMAND 1 (Bottom-Left): DIRECTION (Visible on mobile Wind Lab unless Labo sheet is open) */}
      {/* ================================================================= */}
      {(!isWindLab || !(isCompactScreen || isShortLandscape) || !labDockOpen) && (
        <div
          className="fixed z-20 pointer-events-auto select-none touch-none space-y-1"
          style={{
            left: 'max(0.75rem, env(safe-area-inset-left))',
            bottom:
              isWindLab && !(isCompactScreen || isShortLandscape) && labDockOpen
                ? 'max(11.5rem, env(safe-area-inset-bottom))'
                : isShortLandscape
                  ? 'max(0.6rem, env(safe-area-inset-bottom))'
                  : 'max(0.9rem, env(safe-area-inset-bottom))',
          }}
        >
          {!isShortLandscape && (
            <div className="text-[11px] font-bold text-slate-900 bg-[#f8fafc]/90 border border-slate-900/10 rounded-lg px-2 py-0.5 flex items-center justify-between">
              <span>1. Direction</span>
              <span className="hidden md:inline text-[10px] font-mono-tabular text-slate-500">
                ← / →
              </span>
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
            className={`relative rounded-2xl bg-[#f8fafc]/95 border border-slate-900/16 shadow-lg flex items-center justify-between px-2.5 sm:px-3 cursor-ew-resize ${
              isShortLandscape
                ? 'w-[164px] h-[50px]'
                : isNarrowPortrait
                  ? 'w-[170px] h-[58px]'
                  : 'w-[188px] sm:w-[224px] h-[64px]'
            }`}
          >
            <ChevronLeft className="w-5 h-5 text-sky-700 shrink-0" aria-hidden="true" />
            <span className="text-[10px] sm:text-[11px] font-semibold text-slate-600 pointer-events-none">
              Gauche · Droite
            </span>
            <ChevronRight className="w-5 h-5 text-sky-700 shrink-0" aria-hidden="true" />

            <div
              className="absolute left-1/2 top-2 bottom-2 w-px bg-slate-300 pointer-events-none"
              aria-hidden="true"
            />

            <div
              className={`absolute top-1/2 rounded-xl bg-sky-700 border-2 border-white shadow-md pointer-events-none ${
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
      )}

      {/* Desktop Quick Keyboard Guide (clarifies ↓ = Border / ↑ = Relâcher so beginners never stall) */}
      {!isWindLab && !controlsGuideDismissed && (
        <div
          className="fixed left-1/2 -translate-x-1/2 z-15 hidden lg:flex items-center gap-3 px-3.5 py-1.5 rounded-xl bg-[#f8fafc]/92 border border-slate-900/12 text-[11px] text-slate-700 shadow-sm pointer-events-auto whitespace-nowrap"
          style={{ bottom: 'max(0.95rem, env(safe-area-inset-bottom))' }}
        >
          <span>
            <strong className="font-mono-tabular text-slate-950">← / →</strong> Tourner
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>
            <strong className="font-mono-tabular text-orange-700">↓ ou S</strong> Border (tirer)
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>
            <strong className="font-mono-tabular text-sky-700">↑ ou Z</strong> Relâcher
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>
            <strong className="font-mono-tabular text-slate-950">X</strong> Tout lâcher
          </span>
          <button
            type="button"
            aria-label="Masquer l’aide clavier"
            onClick={() => {
              setControlsGuideDismissed(true);
              try {
                window.sessionStorage.setItem('cvbm_novice_keys_dismissed_v1', '1');
              } catch {
                // ignore
              }
            }}
            className="ml-0.5 text-slate-400 hover:text-slate-800 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* COMMAND 2 (Bottom-Right): ÉCOUTE (Relâcher / Border)              */}
      {/* ================================================================= */}
      {(!isWindLab || !(isCompactScreen || isShortLandscape) || !labDockOpen) && (
        <div
          className="fixed z-20 flex flex-col items-end gap-1 pointer-events-auto select-none touch-none"
          style={{
            right: 'max(0.75rem, env(safe-area-inset-right))',
            bottom:
              isWindLab && !(isCompactScreen || isShortLandscape) && labDockOpen
                ? 'max(11.5rem, env(safe-area-inset-bottom))'
                : isShortLandscape
                  ? 'max(0.6rem, env(safe-area-inset-bottom))'
                  : 'max(0.9rem, env(safe-area-inset-bottom))',
          }}
        >
          {!isShortLandscape && (
            <div className="text-[11px] font-bold text-slate-900 bg-[#f8fafc]/90 border border-slate-900/10 rounded-lg px-2 py-0.5 flex items-center gap-2">
              <span className="hidden md:inline text-[10px] font-mono-tabular text-slate-500">
                ↑ Ouvrir · ↓ Tirer
              </span>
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
            className={`relative rounded-2xl bg-[#f8fafc]/95 border-2 shadow-lg flex flex-col items-center justify-between py-2 touch-none cursor-ns-resize ${
              isShortLandscape
                ? 'w-[68px] h-[140px]'
                : isNarrowPortrait
                  ? 'w-[74px] h-[168px]'
                  : 'w-[84px] h-[200px] py-2.5'
            } ${
              (activity === 'gust_reflex' && gustStage === 'gust_alert') ||
              (activity === 'two_wheels' && twoWheelsStage === 'balancing' && twoWheelsHeelDeg >= 28)
                ? 'border-amber-500 shadow-[0_0_24px_rgba(245,158,11,0.45)]'
                : sheetDragging
                  ? 'border-orange-600'
                  : 'border-slate-900/16'
            }`}
          >
            <span
              className={`text-[9px] sm:text-[10px] font-extrabold pointer-events-none ${
                (activity === 'gust_reflex' && gustStage === 'gust_alert') ||
                (activity === 'two_wheels' && twoWheelsStage === 'balancing' && twoWheelsHeelDeg >= 28)
                  ? 'text-amber-700'
                  : 'text-sky-700'
              }`}
            >
              {activity === 'gust_reflex' && gustStage === 'gust_alert'
                ? '↑ LÂCHE !'
                : activity === 'two_wheels' && twoWheelsStage === 'balancing' && twoWheelsHeelDeg >= 28
                  ? '↑ CHOQUE !'
                  : '↑ Relâcher'}
            </span>

            <div className="relative w-3 sm:w-3.5 flex-1 my-1.5 rounded-full bg-slate-200 overflow-hidden pointer-events-none">
              <div
                className={`absolute top-0 left-0 right-0 rounded-full ${
                  sheetDragging ? '' : 'transition-[height] duration-75'
                } ${
                  telemetry?.sailFlow === 'optimal'
                    ? 'bg-emerald-600'
                    : telemetry?.sailFlow === 'decroche'
                      ? 'bg-orange-500'
                      : 'bg-sky-600'
                }`}
                style={{ height: `${Math.round(displaySheetTrim * 100)}%` }}
              />
            </div>

            <span className="text-[9px] sm:text-[10px] font-bold text-orange-700 pointer-events-none">
              ↓ Border
            </span>

            <div
              className={`absolute left-1/2 rounded-xl bg-orange-600 border-2 border-white shadow-md flex items-center justify-center pointer-events-none ${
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
      )}
    </>
  );
};
