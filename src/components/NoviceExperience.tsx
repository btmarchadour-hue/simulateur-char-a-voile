import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Download,
  GraduationCap,
  Home,
  MoreHorizontal,
  Music,
  Navigation,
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
  Wind,
  X,
} from 'lucide-react';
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
  onTouchSteer,
  onSheetChange,
  onSwitchUiMode,
  onOpenIntro,
}) => {
  const { isShortLandscape, isNarrowPortrait, width } = useViewportLayout();
  const isCompactScreen = width < 960;

  const [introTab, setIntroTab] = useState<SchoolIntroTab>('curriculum');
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
  const [labDockOpen, setLabDockOpen] = useState<boolean>(() => !(width < 960 || isShortLandscape));

  useEffect(() => {
    if (activity === 'wind_lab') {
      setLabDockOpen(!(isCompactScreen || isShortLandscape));
    }
  }, [activity, isCompactScreen, isShortLandscape]);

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

  // =========================================================================
  // PHASE 1: FLAGSHIP ÉCOLE & PÉDAGOGIE LANDING (Unobstructed 3D Beach Stage)
  // =========================================================================
  if (phase === 'intro') {
    const activeQuestion = SCHOOL_QUIZ_QUESTIONS[quizIndex];
    const passportReady = prepStatus.isReadyForBeach;

    return (
      <div className="fixed inset-0 z-30 pointer-events-none flex flex-col">
        {/* Strict 3-Zone Editorial Top Bar (Single row, crisp daylight coastal style) */}
        <header
          className="pointer-events-auto shrink-0 bg-[#f8fafc]/96 border-b border-slate-900/10 text-slate-900 flex items-center justify-between gap-3 sm:gap-6 px-3.5 sm:px-6"
          style={{
            paddingTop: isShortLandscape
              ? 'max(0.45rem, env(safe-area-inset-top))'
              : 'max(0.65rem, env(safe-area-inset-top))',
            paddingBottom: isShortLandscape ? '0.45rem' : '0.65rem',
          }}
        >
          {/* Zone 1: Single-line Brand Wordmark */}
          <div className="flex items-center gap-2.5 shrink-0">
            <ClubLogo variant="mark" size={isShortLandscape ? 26 : 30} />
            <span className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-950 whitespace-nowrap">
              École CVBM
            </span>
          </div>

          {/* Zone 2: Clean Single-Line Navigation Links */}
          <nav
            aria-label="Navigation École"
            className="flex items-center gap-3.5 sm:gap-5 text-xs sm:text-sm font-semibold overflow-x-auto no-scrollbar"
          >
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

          {/* Zone 3: 1 Single Action (Switch cleanly to Club / Free Sailing & Multiplayer) */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleOpenClubMode}
              className="min-h-[38px] px-3 sm:px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              Plage &amp; Club
            </button>
          </div>
        </header>

        {/* Main Stage Composition: Left Editorial Sheet on Desktop, Bottom Sheet on Mobile Portrait, Right Dock on Phone Landscape — 3D Beach & Yacht remain clearly visible! */}
        <div
          className={`flex-1 min-h-0 flex ${
            isShortLandscape
              ? 'flex-row justify-end items-stretch p-2.5'
              : isCompactScreen
                ? 'flex-col justify-end'
                : 'flex-row justify-start items-center px-6 py-5'
          }`}
        >
          <section
            aria-label="Programme pédagogique char à voile"
            className={`pointer-events-auto flex flex-col bg-[#f8fafc]/96 text-slate-900 border border-slate-900/12 shadow-2xl overflow-hidden ${
              isShortLandscape
                ? 'w-[min(410px,54vw)] h-full rounded-2xl'
                : isCompactScreen
                  ? 'w-full h-[64dvh] max-h-[540px] rounded-t-3xl border-b-0'
                  : 'w-[456px] max-h-full rounded-2xl'
            }`}
            style={{
              paddingBottom: isCompactScreen
                ? 'max(0.75rem, env(safe-area-inset-bottom))'
                : undefined,
            }}
          >
            {/* Mobile Sheet Handle */}
            {isCompactScreen && !isShortLandscape && (
              <div className="shrink-0 pt-2.5 pb-1 flex justify-center">
                <div className="w-10 h-1 rounded-full bg-slate-300" aria-hidden="true" />
              </div>
            )}

            {/* Scrollable Body */}
            <div
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6 py-4 sm:py-5 space-y-5"
              style={{ WebkitOverflowScrolling: 'touch' }}
            >
              {introTab === 'curriculum' ? (
                <>
                  {/* Programmed Session Banner & Optional Instructor Welcome Note */}
                  {isCustomStudentSession && stageState.session && (
                    <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-emerald-900">
                        <span>
                          Programme · {stageState.session.groupName} ({stageState.session.instructorName})
                        </span>
                        <span className="font-mono-tabular text-emerald-700">
                          Code {stageState.session.code}
                        </span>
                      </div>
                      {stageState.session.instructorNote && (
                        <p className="text-xs text-emerald-950 leading-relaxed">
                          « {stageState.session.instructorNote} »
                        </p>
                      )}
                      <div className="text-[11px] text-emerald-800 font-medium">
                        {activeModules.length} atelier{activeModules.length > 1 ? 's' : ''} sélectionné
                        {activeModules.length > 1 ? 's' : ''}
                        {activeIncludeQuiz ? ' + Quiz sécurité' : ' · Sans quiz'}
                        {stageState.session.scheduledDate
                          ? ` · Plage le ${stageState.session.scheduledDate}`
                          : ''}
                      </div>
                    </div>
                  )}

                  {/* Active Class Directive Banner when student is connected to an instructor session */}
                  {activeDirectiveMod && (
                    <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-between gap-3">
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
                        className="min-h-[38px] px-3.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer"
                      >
                        Lancer
                      </button>
                    </div>
                  )}

                  {/* Editorial Heading + Honest Preparation Status */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium text-slate-500">
                      <span className="font-bold" style={{ color: prepStatus.sealHex }}>
                        {prepStatus.statusLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular text-slate-600">
                        {prepStatus.overallPercent}%
                      </span>
                    </div>
                    <h1 className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-slate-950 leading-[1.15] [text-wrap:balance]">
                      {isCustomStudentSession
                        ? `Préparation · ${stageState.session?.groupName}`
                        : 'Se préparer au char à voile avant d’arriver sur le sable.'}
                    </h1>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {prepStatus.nextStepHint}
                    </p>
                  </div>

                  {/* Clean Slim Progress Track */}
                  <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-600 transition-[width] duration-300"
                      style={{ width: `${prepStatus.overallPercent}%` }}
                    />
                  </div>

                  {/* Curriculum List: Custom Session OR Full 13 Ateliers grouped by 3 categories */}
                  <div className="space-y-4">
                    {(['fondamentaux', 'manoeuvres', 'securite'] as SchoolModuleCategory[]).map(
                      (cat) => {
                        const mods = activeModules.filter(
                          (m) => m.category === cat && !m.isFinalTest,
                        );
                        if (mods.length === 0) return null;
                        return (
                          <div key={cat} className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-xs pb-1">
                              <span className="font-display font-bold text-slate-800">
                                {SCHOOL_CATEGORY_LABELS[cat]}
                              </span>
                              <span className="font-mono-tabular text-slate-500">
                                {mods.filter((m) => schoolProgress.completedModules[m.id]).length}/
                                {mods.length}
                              </span>
                            </div>
                            <div className="divide-y divide-slate-200 border-t border-b border-slate-200">
                              {mods.map((mod) => {
                                const done = schoolProgress.completedModules[mod.id];
                                const isNext = nextRecommendedModule.id === mod.id && !done;
                                return (
                                  <button
                                    key={mod.id}
                                    type="button"
                                    onClick={() => launchModule(mod.id)}
                                    className="w-full py-2.5 text-left flex items-start justify-between gap-3 group hover:bg-slate-100/80 -mx-2 px-2 rounded-lg transition-colors cursor-pointer"
                                  >
                                    <div className="flex items-start gap-3 min-w-0">
                                      <span
                                        className={`font-mono-tabular text-xs font-bold mt-0.5 shrink-0 ${
                                          done
                                            ? 'text-emerald-700'
                                            : isNext
                                              ? 'text-sky-700'
                                              : 'text-slate-400'
                                        }`}
                                      >
                                        {mod.number}
                                      </span>
                                      <div className="min-w-0">
                                        <div className="font-display text-[15px] font-bold text-slate-950 group-hover:text-sky-800 leading-snug">
                                          {mod.title}
                                        </div>
                                        <p className="text-xs text-slate-600 leading-relaxed mt-0.5">
                                          {mod.subtitle}
                                        </p>
                                      </div>
                                    </div>

                                    <div className="shrink-0 flex flex-col items-end gap-1 pt-0.5">
                                      {done ? (
                                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 whitespace-nowrap">
                                          <CheckCircle2
                                            className="w-4 h-4 shrink-0"
                                            aria-hidden="true"
                                          />
                                          Validé
                                        </span>
                                      ) : (
                                        <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
                                          {mod.durationLabel}
                                        </span>
                                      )}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      },
                    )}

                    {/* Test Final (3 bouées · 2 tours) Highlighted Block if included */}
                    {activeModules
                      .filter((m) => m.isFinalTest)
                      .map((mod) => {
                        const done = schoolProgress.completedModules[mod.id];
                        const bestTime = formatSchoolDurationSec(schoolProgress.bestFinalCourseSec);
                        return (
                          <div key={mod.id} className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-display font-bold text-sky-900">
                                Test final avant la plage
                              </span>
                              {done && schoolProgress.bestFinalCourseSec ? (
                                <span className="font-mono-tabular font-semibold text-emerald-700">
                                  Chrono {bestTime}
                                </span>
                              ) : (
                                <span className="text-slate-500">3 bouées · 2 tours</span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => launchModule(mod.id)}
                              className={`w-full p-3.5 rounded-xl border text-left flex items-start justify-between gap-3 transition-colors cursor-pointer ${
                                done
                                  ? 'bg-emerald-50 border-emerald-300 hover:bg-emerald-100/70'
                                  : 'bg-sky-50/75 border-sky-300 hover:bg-sky-100/70'
                              }`}
                            >
                              <div className="flex items-start gap-3 min-w-0">
                                <span
                                  className={`font-mono-tabular text-xs font-bold mt-0.5 shrink-0 ${
                                    done ? 'text-emerald-700' : 'text-sky-800'
                                  }`}
                                >
                                  {mod.number}
                                </span>
                                <div className="min-w-0">
                                  <div className="font-display text-[15px] font-bold text-slate-950 leading-snug">
                                    {mod.title}
                                  </div>
                                  <p className="text-xs text-slate-600 leading-relaxed mt-0.5">
                                    {mod.subtitle}
                                  </p>
                                </div>
                              </div>
                              <div className="shrink-0 pt-0.5">
                                {done ? (
                                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 whitespace-nowrap">
                                    <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                                    Réussi
                                  </span>
                                ) : (
                                  <span className="text-xs font-bold text-sky-800 whitespace-nowrap">
                                    Lancer
                                  </span>
                                )}
                              </div>
                            </button>
                          </div>
                        );
                      })}
                  </div>

                  {/* Quiet 3-Arrow Sail Reading Key */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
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
                /* ==================== TAB 2 : CARNET, QUIZ SÉCURITÉ & ATTESTATION PRÉPARATION ==================== */
                <div className="space-y-5">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
                      <span className="font-bold" style={{ color: prepStatus.sealHex }}>
                        {prepStatus.statusLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular font-semibold text-slate-700">
                        Quiz {schoolProgress.bestQuizScore ?? 0}/{SCHOOL_QUIZ_QUESTIONS.length}
                      </span>
                    </div>
                    <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950 leading-tight [text-wrap:balance]">
                      Carnet de préparation avant la plage
                    </h1>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {prepStatus.nextStepHint}
                    </p>
                  </div>

                  {/* Honest Readiness Summary (Adapts to Custom Stage Selection) */}
                  <div className={`grid gap-2.5 pt-1 ${activeIncludeQuiz ? 'grid-cols-2' : 'grid-cols-1'}`}>
                    <div
                      className={`p-3 rounded-xl border space-y-0.5 ${
                        completedModulesCount === activeModules.length
                          ? 'bg-emerald-50 border-emerald-300'
                          : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="text-[11px] font-medium text-slate-500">
                        {isCustomStudentSession ? 'Ateliers du programme' : 'Ateliers & Test 3 bouées'}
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
                        className={`p-3 rounded-xl border space-y-0.5 ${
                          (schoolProgress.bestQuizScore ?? 0) >= SCHOOL_QUIZ_PASS_SCORE
                            ? 'bg-emerald-50 border-emerald-300'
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

                  {/* Student & Club Inputs for Personalized Attestation */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-slate-600">
                        Prénom de l’élève
                      </span>
                      <input
                        type="text"
                        maxLength={28}
                        value={schoolProgress.studentName}
                        onChange={(e) => onUpdateStudentName(e.target.value)}
                        placeholder="Ex. Camille, Léo…"
                        className="w-full min-h-[42px] px-3 rounded-xl bg-white border border-slate-300 focus:border-sky-700 focus:outline-none text-sm font-semibold text-slate-950 placeholder:text-slate-400"
                      />
                      <span className="block text-[11px] text-slate-500">
                        Prénom (ou prénom + initiale) uniquement.
                      </span>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-slate-600">Nom du club</span>
                      <input
                        type="text"
                        maxLength={52}
                        value={stageState.session?.clubName || schoolProgress.clubName}
                        disabled={Boolean(stageState.session)}
                        onChange={(e) => onUpdateClubName(e.target.value)}
                        className="w-full min-h-[42px] px-3 rounded-xl bg-white disabled:bg-slate-100 border border-slate-300 focus:border-sky-700 focus:outline-none text-xs font-semibold text-slate-900"
                      />
                    </label>
                  </div>

                  {/* Direct Attestation PNG Download + Class Sync Shortcut */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadMyDiploma}
                      className="min-h-[44px] px-3 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      Attestation (PNG)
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

                  {/* Interactive 6-Question Quiz (when included in program) */}
                  {activeIncludeQuiz && !quizFinished && activeQuestion ? (
                    <div className="pt-4 border-t border-slate-200 space-y-3">
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span className="font-semibold text-sky-800">
                          Quiz sécurité · Question {quizIndex + 1}/{SCHOOL_QUIZ_QUESTIONS.length}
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
                          let cls =
                            'bg-white border-slate-300 text-slate-800 hover:border-sky-600';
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
                                <Check
                                  className="w-4 h-4 text-emerald-700 shrink-0"
                                  aria-hidden="true"
                                />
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
                    /* Passport & Diploma Result Summary */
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
                              {schoolProgress.bestQuizScore ?? quizScore}/
                              {SCHOOL_QUIZ_QUESTIONS.length}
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
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Single Dominant Primary CTA Footer (only in Curriculum tab) */}
            {introTab === 'curriculum' && (
              <div className="shrink-0 px-5 sm:px-6 py-3.5 border-t border-slate-200 bg-white flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => launchModule(nextRecommendedModule.id)}
                  className="flex-1 min-h-[48px] px-5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white font-display font-bold text-sm flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] transition-transform cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-white shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {completedModulesCount === 0
                      ? `Démarrer · ${nextRecommendedModule.number}. ${nextRecommendedModule.title}`
                      : `Continuer · ${nextRecommendedModule.number}. ${nextRecommendedModule.title}`}
                  </span>
                </button>
              </div>
            )}
          </section>

          {/* Subtle Floating 3D Stage Caption on Desktop Right Corner (shows Wind-Rose legend live on beach) */}
          {!isCompactScreen && (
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
          )}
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
  const absTwa = Math.abs((((trueWindFrom - headingDeg) % 360) + 540) % 360 - 180);
  const pointOfSail = classifyPointOfSail(absTwa);
  const windArrowDeg = telemetry ? telemetry.trueWindFromDeg - telemetry.headingDeg + 180 : 90;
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

          <div className="flex items-center gap-1.5 sm:gap-2">
            <span
              className={`${
                isShortLandscape ? 'w-6 h-6' : 'w-7 h-7'
              } rounded-full bg-sky-100 border border-sky-300 flex items-center justify-center shrink-0`}
              title="Direction du vent"
            >
              <Navigation
                className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-700 fill-sky-600/25 transition-transform duration-150"
                style={{ transform: `rotate(${windArrowDeg}deg)` }}
                aria-hidden="true"
              />
            </span>
            <div className="leading-tight">
              <div className="font-mono-tabular text-[11px] sm:text-xs font-bold text-slate-900 whitespace-nowrap flex items-center gap-1.5">
                <span>{telemetry ? Math.round(telemetry.trueWindKts) : Math.round(labWindKts)} nds</span>
                {!isNarrowPortrait && (
                  <>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span style={{ color: pointOfSail.accentHex }}>{pointOfSail.shortLabel}</span>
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

          {!isShortLandscape && !isNarrowPortrait && !isWindLab && (
            <button
              type="button"
              onClick={onToggleSailVectors}
              title="Afficher ou masquer les 3 flèches sur la voile"
              className={`hidden md:flex min-h-[42px] px-3 rounded-xl border text-xs font-bold items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-sm ${
                showSailVectors
                  ? 'bg-sky-700 border-sky-700 text-white'
                  : 'bg-[#f8fafc]/95 border-slate-900/12 text-slate-700'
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
            className={`${headerBtnSize} rounded-xl bg-[#f8fafc]/95 border border-slate-900/12 text-slate-800 flex items-center justify-center cursor-pointer shadow-sm`}
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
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
                onToggleSailVectors();
                setMoreMenuOpen(false);
              }}
              className="w-full min-h-[44px] px-3 rounded-xl hover:bg-slate-100 text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Wind className="w-4 h-4 text-sky-700 shrink-0" aria-hidden="true" />
                Flèches voile
              </span>
              <span className={showSailVectors ? 'text-sky-700 font-bold' : 'text-slate-400'}>
                {showSailVectors ? 'On' : 'Off'}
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
        <SchoolWindLabPanel
          telemetry={telemetry}
          windKts={labWindKts}
          windFromDeg={labWindFromDeg}
          timeScale={simTimeScale}
          cameraMode={cameraMode}
          showWindRose={showWindRose}
          showSailVectors={showSailVectors}
          showWindField={showWindField}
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
          onResetLab={onResetPractice}
        />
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
          const isUrgentBanner =
            isUrgentGust || isTwoWheelsWarning || isCleanStartWarn || isSoftSandWarn;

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
            case 'smooth_gybe':
              bannerTitle = currentSmoothGybeSpec.title;
              bannerInstruction = currentSmoothGybeSpec.instruction;
              break;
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
                  {/* Dynamic Practice Switcher Bar (filters cleanly to active session or all practice modules) */}
                  <div className="pointer-events-auto inline-flex items-center gap-0.5 p-1 rounded-xl bg-[#f8fafc]/95 border border-slate-900/12 shadow-sm shrink-0 overflow-x-auto max-w-full no-scrollbar">
                    {activePracticeModules.map((item) => {
                      const active = activity === item.id;
                      const done = schoolProgress.completedModules[item.id];
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => launchModule(item.id)}
                          className={`px-2 sm:px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                            active
                              ? 'bg-sky-700 text-white'
                              : done
                                ? 'text-emerald-700 hover:bg-emerald-50'
                                : 'text-slate-600 hover:text-slate-950'
                          }`}
                        >
                          {compactHint ? item.shortTitle : `${item.number} · ${item.shortTitle}`}
                        </button>
                      );
                    })}
                  </div>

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
                          <span className="font-mono-tabular text-emerald-700">
                            · {finalCourseHud.distM} m · {turnCueLabel} ·{' '}
                            {formatSchoolDurationSec(finalCourseHud.elapsedSec)}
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
                    <button
                      type="button"
                      onClick={() => {
                        setDismissedVictory(false);
                        onResetPractice();
                      }}
                      className="w-full min-h-[46px] rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" aria-hidden="true" />
                      Réessayer l’atelier
                    </button>
                  </div>
                </div>
              )}

              {/* Capsize Recovery Button */}
              {telemetry?.capsized && !isDrillFault && (
                <div
                  className="fixed inset-x-0 z-20 flex justify-center px-4 pointer-events-none"
                  style={{ top: isShortLandscape ? '5.75rem' : '9rem' }}
                >
                  <button
                    type="button"
                    onClick={onResetPractice}
                    className="pointer-events-auto min-h-[46px] px-5 rounded-xl bg-amber-600 text-white font-display font-bold text-sm flex items-center gap-2 shadow-xl cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                    Redresser le char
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
                ↑ / ↓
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
                  : 'Relâcher'}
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
              Border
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
