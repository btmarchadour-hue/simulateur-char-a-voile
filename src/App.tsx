import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { BeachMinimap } from './components/BeachMinimap';
import { MobileHud } from './components/MobileHud';
import type { NovicePhase } from './components/NoviceExperience';
import { PalonnierWidget } from './components/PalonnierWidget';
import {
  formatChrono,
  type FreeLapFinishSummary,
  RaceChronoOverlay,
  type RaceMilestoneFlash,
  type SpeedRunFinishSummary,
  type SpeedRunLiveState,
} from './components/RaceChronoOverlay';
import { SailProfileWidget } from './components/SailProfileWidget';
import type { SchoolModalAccessMode } from './components/SchoolStageModal';
import { SheetRail } from './components/SheetRail';
import { TelemetryHud } from './components/TelemetryHud';
import { type ActivePanel, TopBar } from './components/TopBar';

const GaragePanel = lazy(() =>
  import('./components/GaragePanel').then((m) => ({ default: m.GaragePanel })),
);
const LeaderboardModal = lazy(() =>
  import('./components/LeaderboardModal').then((m) => ({ default: m.LeaderboardModal })),
);
const MultiplayerHud = lazy(() =>
  import('./components/MultiplayerHud').then((m) => ({ default: m.MultiplayerHud })),
);
const NoviceExperience = lazy(() =>
  import('./components/NoviceExperience').then((m) => ({ default: m.NoviceExperience })),
);
const RaceLobbyModal = lazy(() =>
  import('./components/RaceLobbyModal').then((m) => ({ default: m.RaceLobbyModal })),
);
const SchoolStageModal = lazy(() =>
  import('./components/SchoolStageModal').then((m) => ({ default: m.SchoolStageModal })),
);
const SpotifyMiniPlayer = lazy(() =>
  import('./components/SpotifyMiniPlayer').then((m) => ({ default: m.SpotifyMiniPlayer })),
);
const SpotsModal = lazy(() =>
  import('./components/SpotsModal').then((m) => ({ default: m.SpotsModal })),
);
import {
  type QuickCourseMode,
  type RideStylePreset,
  type StartCameraChoice,
  WelcomeOverlay,
  type WindChoicePreset,
} from './components/WelcomeOverlay';
import { WindScaleLegend } from './components/WindScaleLegend';
import { SimAudioEngine } from './sim/audio';
import {
  COURSE_PRESETS,
  FRENCH_SPOTS,
  SAIL_COLOR_THEMES,
  SAIL_SIZE_PRESETS,
  SPOT_BY_ID,
} from './sim/catalog';
import { BeachSceneController } from './sim/beachScene';
import {
  type AppUiMode,
  detectDefaultUiMode,
  type GyroCalibrationSettings,
  type GyroSensitivityPreset,
  type GyroStatus,
  loadGyroCalibrationSettings,
  type MobileControlMode,
  MobileGyroController,
  saveGyroCalibrationSettings,
} from './sim/mobileMotion';
import { MultiplayerRaceClient } from './sim/multiplayerClient';
import {
  computeGridStartPose,
  type MultiplayerProfile,
  type MultiplayerRoomSettings,
  type MultiplayerTransportKind,
  type PublicRoomSummary,
  type RaceChatMessage,
  type RacePlayerState,
  type RaceRoomSnapshot,
  sanitizePilotName,
  sanitizeRoomCode,
  sortRaceStandings,
} from './sim/multiplayerTypes';
import { useClubAuth } from './hooks/useClubAuth';
import { useVoiceClips } from './hooks/useVoiceClips';
import { LandYachtSimulation, MarkRoundingTracker } from './sim/physics';
import {
  computeNoviceDemoAutopilot,
  NOVICE_APPARENT_WIND_STAGES,
  NOVICE_APPARENT_WIND_TARGET_SEC,
  NOVICE_BEACH_HAZARD_ZONES,
  NOVICE_BEACH_HAZARDS_GOAL,
  NOVICE_BEACH_HAZARDS_STAGES,
  NOVICE_BEACH_HAZARDS_START,
  NOVICE_CLEAN_START_STAGES,
  NOVICE_COURSE_MARKS,
  NOVICE_DEMO_STEPS,
  NOVICE_FINAL_COURSE_LAPS,
  NOVICE_FINAL_COURSE_LEG_TIPS,
  NOVICE_FINAL_COURSE_MARKS,
  NOVICE_FINAL_COURSE_START_POSE,
  NOVICE_GUST_STAGES,
  NOVICE_PARKING_STAGES,
  NOVICE_PARKING_ZONE,
  NOVICE_PRACTICE_STAGES,
  NOVICE_RIGHT_OF_WAY_GOAL,
  NOVICE_RIGHT_OF_WAY_STAGES,
  NOVICE_RIGHT_OF_WAY_START,
  NOVICE_SMOOTH_GYBE_MARKS,
  NOVICE_SMOOTH_GYBE_STAGES,
  NOVICE_SMOOTH_GYBE_START,
  NOVICE_SMOOTH_GYBE_TOTAL,
  NOVICE_START_POSE,
  NOVICE_TWO_WHEELS_STAGES,
  NOVICE_TWO_WHEELS_TARGET_SEC,
  NOVICE_UPWIND_MARK,
  NOVICE_UPWIND_START_POSE,
  NOVICE_UPWIND_TACK_STAGES,
  NOVICE_WIND_FROM_DEG,
  NOVICE_WIND_KTS,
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
  NoviceVoiceOver,
} from './sim/noviceDemo';
import {
  DEFAULT_SCHOOL_CLUB_NAME,
  loadSchoolProgress,
  saveSchoolProgress,
  SCHOOL_MODULES,
  type SchoolModuleId,
  type SchoolProgressState,
} from './sim/schoolCurriculum';
import {
  loadPersistedHostCredentials,
  loadPersistedStudentSession,
  SchoolStageClient,
  type StageClientState,
} from './sim/stageClient';
import {
  addClubInstructor,
  checkCurrentUserInstructorAccess,
  createInstructorCloudStage,
  deleteCloudStage,
  fetchStudentCloudSubmission,
  listClubInstructors,
  listInstructorCloudStages,
  lookupCloudStage,
  removeCloudStageStudent,
  removeClubInstructor,
  subscribeInstructorCloudStage,
  subscribeStudentCloudStage,
  updateCloudStageFields,
  upsertStudentCloudSubmission,
  type CloudStageSummary,
  type ClubInstructorRecord,
  type StudentCloudSubmissionSummary,
} from './sim/stageFirestore';
import {
  sanitizeStageCode,
  type StageSessionSnapshot,
  type StageStudentActivity,
} from './sim/stageTypes';
import { fetchCloudPilotProfile, saveCloudPilotProfile } from './sim/pilotProfileFirestore';
import { buildReferenceGhostForCourse, type GhostMode } from './sim/ghostReference';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ScreenWakeLockManager } from './sim/wakeLock';
import {
  vibrateBuoy,
  vibrateCountdownTick,
  vibrateFinish,
  vibrateGo,
  vibrateTwoWheelRecord,
} from './sim/haptics';
import {
  computeChronoMedal,
  computeSpeed30Medal,
  computeTwoWheelMedal,
  getCourseDisplayName,
  getDailyChallenge,
  type LeaderboardMode,
  loadLocalClubRecords,
  type LocalClubRecords,
  queuePendingClubScore,
  saveLocalClubRecords,
  submitClubScore,
  type SubmitClubScoreInput,
} from './sim/leaderboard';
import {
  type IncomingChallenge,
  parseChallengeFromUrl,
  shareResultCard,
} from './sim/shareCard';
import {
  buildInitialWeatherMap,
  fetchAllSpotsLiveWeather,
  pickBestWindSpot,
} from './sim/realWind';
import type {
  CameraMode,
  CourseMark,
  CustomPanoramaSettings,
  RaceRecord,
  SailSizeId,
  SandType,
  SimTelemetry,
  SpeedUnit,
  SpotId,
  SpotLiveWeather,
  YachtCustomization,
} from './sim/types';

const PROFILE_STORAGE_KEY = 'ventlibre_vr_profile_v3';
const CHRONO_STORAGE_KEY = 'cvbm_chrono_records_v1';
const SPLITS_STORAGE_KEY = 'cvbm_best_splits_v1';
const PANORAMA_STORAGE_KEY = 'cvbm_spot_panoramas_v1';
const UI_MODE_STORAGE_KEY = 'cvbm_ui_mode_ecole_v2';
const PILOT_NAME_STORAGE_KEY = 'cvbm_pilot_name_v1';

type BestSplitsMap = Record<string, number[]>;

function loadSavedBestSplits(): BestSplitsMap {
  try {
    const raw = window.localStorage.getItem(SPLITS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as BestSplitsMap;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function loadSavedPilotName(): string {
  try {
    const raw = window.localStorage.getItem(PILOT_NAME_STORAGE_KEY);
    if (raw && raw.trim()) return sanitizePilotName(raw);
  } catch {
    // ignore
  }
  return 'Pilote CVBM';
}

function getInviteCodeFromUrl(): string {
  try {
    const code = new URLSearchParams(window.location.search).get('course');
    return code ? sanitizeRoomCode(code) : '';
  } catch {
    return '';
  }
}

function loadSavedUiMode(): AppUiMode {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('course') || params.get('defi')) {
      return detectDefaultUiMode();
    }
    const raw = window.localStorage.getItem(UI_MODE_STORAGE_KEY);
    if (raw === 'pc' || raw === 'mobile' || raw === 'novice') return raw;
  } catch {
    // ignore storage access errors
  }
  // Launch directly into the flagship École & Pédagogie edition
  return 'novice';
}

type ChronoRecordsMap = Record<string, RaceRecord>;
type PanoramasBySpotMap = Partial<Record<SpotId, CustomPanoramaSettings>>;

function loadSavedPanoramas(): PanoramasBySpotMap {
  try {
    const raw = window.localStorage.getItem(PANORAMA_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as PanoramasBySpotMap;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function loadSavedChronoRecords(): ChronoRecordsMap {
  try {
    const raw = window.localStorage.getItem(CHRONO_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as ChronoRecordsMap;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

const DEFAULT_CUSTOMIZATION: YachtCustomization = {
  yachtClassId: 'cvbm_ecole',
  sailSizeId: '4.5',
  hullColor: '#1d63dc',
  sailThemeId: SAIL_COLOR_THEMES[0].id,
  sailPrimaryColor: SAIL_COLOR_THEMES[0].primaryHex,
  sailAccentColor: SAIL_COLOR_THEMES[0].accentHex,
  sailNumber: 'CVBM 29',
};

const CAMERA_CYCLE: CameraMode[] = ['haute', 'char', 'pilote', 'dessus', 'atelier'];

function loadSavedCustomization(): YachtCustomization {
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return DEFAULT_CUSTOMIZATION;
    const parsed = JSON.parse(raw) as Partial<YachtCustomization>;
    const validSail: SailSizeId =
      parsed.sailSizeId && parsed.sailSizeId in SAIL_SIZE_PRESETS
        ? parsed.sailSizeId
        : DEFAULT_CUSTOMIZATION.sailSizeId;
    return {
      yachtClassId: 'cvbm_ecole',
      sailSizeId: validSail,
      hullColor:
        typeof parsed.hullColor === 'string' && parsed.hullColor.startsWith('#')
          ? parsed.hullColor
          : DEFAULT_CUSTOMIZATION.hullColor,
      sailThemeId:
        typeof parsed.sailThemeId === 'string'
          ? parsed.sailThemeId
          : DEFAULT_CUSTOMIZATION.sailThemeId,
      sailPrimaryColor:
        typeof parsed.sailPrimaryColor === 'string'
          ? parsed.sailPrimaryColor
          : DEFAULT_CUSTOMIZATION.sailPrimaryColor,
      sailAccentColor:
        typeof parsed.sailAccentColor === 'string'
          ? parsed.sailAccentColor
          : DEFAULT_CUSTOMIZATION.sailAccentColor,
      sailNumber:
        typeof parsed.sailNumber === 'string' && parsed.sailNumber.trim().length > 0
          ? parsed.sailNumber.slice(0, 9).toUpperCase()
          : DEFAULT_CUSTOMIZATION.sailNumber,
    };
  } catch {
    return DEFAULT_CUSTOMIZATION;
  }
}

function getMarksForCourseMode(mode: QuickCourseMode): CourseMark[] {
  if (mode === 'free') return [];
  const preset = COURSE_PRESETS.find((c) => c.id === mode);
  return preset ? preset.marks : [];
}

export function App(): React.ReactElement {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const simRef = useRef<LandYachtSimulation | null>(null);
  const sceneRef = useRef<BeachSceneController | null>(null);
  const audioRef = useRef<SimAudioEngine | null>(null);

  const keysRef = useRef<Set<string>>(new Set());
  const keySteerRef = useRef<number>(0);
  const buttonSteerRef = useRef<-1 | 0 | 1>(0);
  const directSteerRef = useRef<number | null>(null);
  const directSheetRef = useRef<number | null>(null);
  const dragSteerRef = useRef<number | null>(null);
  const prevDriveCamRef = useRef<CameraMode>('haute');
  const showWelcomeRef = useRef<boolean>(true);
  const activePanelRef = useRef<ActivePanel>('play');
  const courseModeRef = useRef<QuickCourseMode>('test_2');
  const activeMarkIdxRef = useRef<number>(1);
  const chronoRecordsRef = useRef<ChronoRecordsMap>(loadSavedChronoRecords());
  const bestSplitsRef = useRef<BestSplitsMap>(loadSavedBestSplits());
  const currentRunSplitsRef = useRef<number[]>([]);
  const peakRaceSpeedRef = useRef<number>(0);
  const prevSoloRacePhaseRef = useRef<string>('idle');
  const lastCountdownNumRef = useRef<number>(0);
  const freeLapStartMsRef = useRef<number>(0);
  const freeLapPeakKmhRef = useRef<number>(0);
  const freeLapCountRef = useRef<number>(0);
  const flashTimerRef = useRef<number | null>(null);
  const flashSeqRef = useRef<number>(0);
  const userManuallyMutedRef = useRef<boolean>(false);

  // Club Leaderboard, Daily Challenge, Speed 30s, Two-Wheel Balance & Share state
  const [dailyChallenge] = useState(() => getDailyChallenge());
  const [incomingChallenge, setIncomingChallenge] = useState<IncomingChallenge | null>(() =>
    parseChallengeFromUrl(),
  );
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [leaderboardOpen, setLeaderboardOpen] = useState<boolean>(false);
  const [leaderboardTab, setLeaderboardTab] = useState<LeaderboardMode>('daily');
  const [leaderboardLapsOverride, setLeaderboardLapsOverride] = useState<number | null>(null);
  const [spotifyOpen, setSpotifyOpen] = useState<boolean>(false);
  const [spotifyActive, setSpotifyActive] = useState<boolean>(false);

  const handleOpenSpotify = useCallback(() => {
    setSpotifyActive(true);
    setSpotifyOpen(true);
  }, []);

  const handleToggleSpotify = useCallback(() => {
    setSpotifyOpen((prev) => {
      const next = !prev;
      if (next) setSpotifyActive(true);
      return next;
    });
  }, []);
  const [localClubRecords, setLocalClubRecords] = useState<LocalClubRecords>(() =>
    loadLocalClubRecords(),
  );
  const localClubRecordsRef = useRef<LocalClubRecords>(localClubRecords);
  const [isDailyChallengeRun, setIsDailyChallengeRun] = useState<boolean>(false);
  const isDailyChallengeRunRef = useRef<boolean>(false);

  // Speed Run 30s state & refs
  const [speedRunLive, setSpeedRunLive] = useState<SpeedRunLiveState>({
    active: false,
    remainingSec: 30,
    peakSpeedKmh: 0,
  });
  const [speedRunFinish, setSpeedRunFinish] = useState<SpeedRunFinishSummary | null>(null);
  const speedRunActiveRef = useRef<boolean>(false);
  const speedRunEndMsRef = useRef<number>(0);
  const speedRunPeakRef = useRef<number>(0);
  const speedRunLastBeepSecRef = useRef<number>(0);
  const speedRunLastUiMsRef = useRef<number>(0);

  // Two-Wheel Balance streak state & refs
  const [twoWheelActiveSec, setTwoWheelActiveSec] = useState<number>(0);
  const twoWheelStartMsRef = useRef<number>(0);
  const twoWheelStreakRef = useRef<number>(0);
  const twoWheelLastUiMsRef = useRef<number>(0);

  const [showWelcome, setShowWelcome] = useState<boolean>(true);
  const [customization, setCustomization] = useState<YachtCustomization>(() =>
    loadSavedCustomization(),
  );
  const customizationRef = useRef<YachtCustomization>(customization);
  const [activeSpotId, setActiveSpotId] = useState<SpotId>('lestrevet');
  const activeSpotIdRef = useRef<SpotId>(activeSpotId);
  const [weatherMap, setWeatherMap] = useState<Record<SpotId, SpotLiveWeather>>(() =>
    buildInitialWeatherMap(),
  );
  const [loadingWeather, setLoadingWeather] = useState<boolean>(true);
  const [sandType, setSandType] = useState<SandType>('lisse');
  const [autoSandBySpot, setAutoSandBySpot] = useState<boolean>(true);
  const [usingTestBreeze, setUsingTestBreeze] = useState<boolean>(false);
  const [courseMode, setCourseMode] = useState<QuickCourseMode>('test_2');
  const [chronoEnabled, setChronoEnabled] = useState<boolean>(true);
  const [chronoLaps, setChronoLaps] = useState<number>(2);
  const [chronoRecords, setChronoRecords] = useState<ChronoRecordsMap>(
    () => chronoRecordsRef.current,
  );
  const [peakRaceSpeedKmh, setPeakRaceSpeedKmh] = useState<number>(0);
  const [isNewBestChrono, setIsNewBestChrono] = useState<boolean>(false);
  const [activeMarkIdx, setActiveMarkIdx] = useState<number>(1);
  const [milestoneFlash, setMilestoneFlash] = useState<RaceMilestoneFlash | null>(null);
  const [freeLapFinish, setFreeLapFinish] = useState<FreeLapFinishSummary | null>(null);

  const triggerMilestoneFlash = useCallback(
    (title: string, subtitle?: string, tone: RaceMilestoneFlash['tone'] = 'emerald', ms = 1650) => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
      flashSeqRef.current += 1;
      setMilestoneFlash({ id: flashSeqRef.current, title, subtitle, tone });
      flashTimerRef.current = window.setTimeout(() => {
        setMilestoneFlash(null);
        flashTimerRef.current = null;
      }, ms);
    },
    [],
  );

  const [activePanel, setActivePanel] = useState<ActivePanel>('play');
  const [cameraMode, setCameraMode] = useState<CameraMode>('atelier');
  const [showWindField, setShowWindField] = useState<boolean>(true);
  const [showSailVectors, setShowSailVectors] = useState<boolean>(true);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);
  const [speedUnit, setSpeedUnit] = useState<SpeedUnit>('kmh');
  const [telemetry, setTelemetry] = useState<SimTelemetry | null>(null);
  const [panoramasBySpot, setPanoramasBySpot] = useState<PanoramasBySpotMap>(() =>
    loadSavedPanoramas(),
  );
  const [panoramaStorageNotice, setPanoramaStorageNotice] = useState<string | null>(null);

  const [uiMode, setUiMode] = useState<AppUiMode>(() => loadSavedUiMode());
  const [mobileControlMode, setMobileControlMode] = useState<MobileControlMode>('touch');
  const [assistSheet, setAssistSheet] = useState<boolean>(false);
  const [windChoice, setWindChoice] = useState<WindChoicePreset>('live');
  const [rideStyle, setRideStyle] = useState<RideStylePreset>('normal');
  const [startCamera, setStartCamera] = useState<StartCameraChoice>(() =>
    loadSavedUiMode() === 'mobile' ? 'haute' : 'pilote',
  );
  const [gyroStatus, setGyroStatus] = useState<GyroStatus>('idle');
  const [gyroSteerDisplay, setGyroSteerDisplay] = useState<number>(0);
  const [gyroSettings, setGyroSettings] = useState<GyroCalibrationSettings>(() =>
    loadGyroCalibrationSettings(),
  );
  const gyroSettingsRef = useRef<GyroCalibrationSettings>(gyroSettings);
  const wakeLockRef = useRef<ScreenWakeLockManager | null>(null);

  // Version Découverte (Novice) state: Intro -> Live 3D Narrated Demo -> 2-Control Practice
  const [novicePhase, setNovicePhase] = useState<NovicePhase>('intro');
  const [noviceDemoStep, setNoviceDemoStep] = useState<number>(0);
  const [noviceDemoPaused, setNoviceDemoPaused] = useState<boolean>(false);
  const [noviceDemoControls, setNoviceDemoControls] = useState<{ steer: number; sheet: number }>({
    steer: 0,
    sheet: 0.3,
  });
  const [noviceVoiceMuted, setNoviceVoiceMuted] = useState<boolean>(false);
  const [noviceActivity, setNoviceActivity] = useState<NoviceActivityId>('first_lap');
  const [novicePracticeStage, setNovicePracticeStage] =
    useState<NovicePracticeStageId>('start_open');
  const [noviceGustStage, setNoviceGustStage] = useState<NoviceGustStageId>('build_speed');
  const [noviceTwoWheelsStage, setNoviceTwoWheelsStage] =
    useState<NoviceTwoWheelsStageId>('build_lift');
  const [noviceTwoWheelsHoldSec, setNoviceTwoWheelsHoldSec] = useState<number>(0);
  const [noviceTwoWheelsHeelDeg, setNoviceTwoWheelsHeelDeg] = useState<number>(0);
  const [noviceParkingStage, setNoviceParkingStage] =
    useState<NoviceParkingStageId>('approach');
  const [noviceParkingDistM, setNoviceParkingDistM] = useState<number>(98);
  const [noviceParkingFeedback, setNoviceParkingFeedback] = useState<
    'none' | 'short' | 'overshot'
  >('none');
  const [noviceCleanStartStage, setNoviceCleanStartStage] =
    useState<NoviceCleanStartStageId>('release_and_bear_away');
  const [noviceCleanStartStallWarn, setNoviceCleanStartStallWarn] = useState<boolean>(false);
  const [noviceUpwindTackStage, setNoviceUpwindTackStage] =
    useState<NoviceUpwindTackStageId>('first_board');
  const [noviceUpwindTackCount, setNoviceUpwindTackCount] = useState<number>(0);
  const [noviceUpwindDistM, setNoviceUpwindDistM] = useState<number>(80);
  const [noviceSmoothGybeStage, setNoviceSmoothGybeStage] =
    useState<NoviceSmoothGybeStageId>('approach_broad');
  const [noviceSmoothGybeHud, setNoviceSmoothGybeHud] = useState<SmoothGybeHudState>({
    completedCount: 0,
    totalCount: NOVICE_SMOOTH_GYBE_TOTAL,
    turnSide: 'right',
    distToBuoyM: 74,
    sheetOk: true,
    wrongWayTack: false,
    buoyLabel: NOVICE_SMOOTH_GYBE_MARKS[0].label,
  });
  const [noviceApparentWindStage, setNoviceApparentWindStage] =
    useState<NoviceApparentWindStageId>('trim_green');
  const [noviceApparentWindHoldSec, setNoviceApparentWindHoldSec] = useState<number>(0);
  const [noviceRightOfWayStage, setNoviceRightOfWayStage] =
    useState<NoviceRightOfWayStageId>('navigate_traffic');
  const [noviceRightOfWayDistM, setNoviceRightOfWayDistM] = useState<number>(164);
  const [noviceBeachHazardsStage, setNoviceBeachHazardsStage] =
    useState<NoviceBeachHazardsStageId>('slalom_clean');
  const [noviceBeachHazardsDistM, setNoviceBeachHazardsDistM] = useState<number>(174);
  const [noviceBeachHazardsInSoftSand, setNoviceBeachHazardsInSoftSand] = useState<boolean>(false);
  const [noviceFinalCourseHud, setNoviceFinalCourseHud] = useState<NoviceFinalCourseHudState>({
    stage: 'running',
    lap: 1,
    totalLaps: NOVICE_FINAL_COURSE_LAPS,
    targetMarkIdx: 1,
    targetLabel: NOVICE_FINAL_COURSE_MARKS[1].label,
    legTip: NOVICE_FINAL_COURSE_LEG_TIPS[1],
    distM: 120,
    elapsedSec: 0,
    turnCue: 'straight',
  });
  const [showWindRose, setShowWindRose] = useState<boolean>(true);
  const [simTimeScale, setSimTimeScale] = useState<number>(1);
  const [labWindKts, setLabWindKts] = useState<number>(NOVICE_WIND_KTS);
  const [labWindFromDeg, setLabWindFromDeg] = useState<number>(NOVICE_WIND_FROM_DEG);
  const [schoolProgress, setSchoolProgress] = useState<SchoolProgressState>(() =>
    loadSchoolProgress(),
  );
  const stageClientRef = useRef<SchoolStageClient | null>(null);
  const [stageState, setStageState] = useState<StageClientState>({
    role: 'none',
    connected: false,
    session: null,
    studentId: '',
    error: null,
  });
  const [isAuthorizedInstructor, setIsAuthorizedInstructor] = useState<boolean>(false);
  const [checkingInstructorAccess, setCheckingInstructorAccess] = useState<boolean>(false);
  const [instructorsList, setInstructorsList] = useState<ClubInstructorRecord[]>([]);
  const [loadingInstructors, setLoadingInstructors] = useState<boolean>(false);
  const [cloudStages, setCloudStages] = useState<CloudStageSummary[]>([]);
  const [loadingCloudStages, setLoadingCloudStages] = useState<boolean>(false);
  const [activeCloudHostCode, setActiveCloudHostCode] = useState<string | null>(null);
  const [cloudHostSnapshot, setCloudHostSnapshot] = useState<StageSessionSnapshot | null>(null);
  const [activeCloudStudentStage, setActiveCloudStudentStage] = useState<CloudStageSummary | null>(
    null,
  );
  const [cloudStudentDirectiveSeq, setCloudStudentDirectiveSeq] = useState<number>(0);
  const [cloudStageError, setCloudStageError] = useState<string | null>(null);
  const [stageModalOpen, setStageModalOpen] = useState<boolean>(false);
  const [stageModalDefaultMode, setStageModalDefaultMode] =
    useState<SchoolModalAccessMode>('student');
  const [stageUrlCode, setStageUrlCode] = useState<string | null>(null);
  const [dismissedDirectiveSeq, setDismissedDirectiveSeq] = useState<number>(0);

  const novicePhaseRef = useRef<NovicePhase>(novicePhase);
  const noviceActivityRef = useRef<NoviceActivityId>(noviceActivity);
  const noviceDemoStepRef = useRef<number>(noviceDemoStep);
  const noviceDemoPausedRef = useRef<boolean>(noviceDemoPaused);
  const noviceDemoStepStartMsRef = useRef<number>(0);
  const noviceDemoVoiceDoneRef = useRef<boolean>(false);
  const noviceDemoLastHudSyncMsRef = useRef<number>(0);
  const novicePracticeStageRef = useRef<NovicePracticeStageId>(novicePracticeStage);
  const novicePracticeReachedTurnRef = useRef<boolean>(false);
  const freeMarkRoundingRef = useRef<MarkRoundingTracker>(new MarkRoundingTracker());
  const noviceGustStageRef = useRef<NoviceGustStageId>(noviceGustStage);
  const noviceGustStartMsRef = useRef<number>(0);
  const noviceGustTriggeredMsRef = useRef<number>(0);
  const noviceGustWheelLiftedRef = useRef<boolean>(false);
  const noviceTwoWheelsStageRef = useRef<NoviceTwoWheelsStageId>(noviceTwoWheelsStage);
  const noviceTwoWheelsHoldSecRef = useRef<number>(0);
  const noviceTwoWheelsDropGraceRef = useRef<number>(0);
  const noviceTwoWheelsLastHudSyncMsRef = useRef<number>(0);
  const noviceParkingStageRef = useRef<NoviceParkingStageId>(noviceParkingStage);
  const noviceParkingFeedbackRef = useRef<'none' | 'short' | 'overshot'>('none');
  const noviceParkingLastHudSyncMsRef = useRef<number>(0);
  const noviceCleanStartStageRef = useRef<NoviceCleanStartStageId>('release_and_bear_away');
  const noviceCleanStartStallWarnRef = useRef<boolean>(false);
  const noviceUpwindRef = useRef<{
    stage: NoviceUpwindTackStageId;
    tackSign: 1 | -1;
    tackCount: number;
    lastHudSyncMs: number;
  }>({
    stage: 'first_board',
    tackSign: 1,
    tackCount: 0,
    lastHudSyncMs: 0,
  });
  const noviceSmoothGybeRef = useRef<{
    stage: NoviceSmoothGybeStageId;
    completedCount: number;
    passedDownwind: boolean;
    easedSheet: boolean;
    wrongWayWarnMs: number;
    lastHudSyncMs: number;
  }>({
    stage: 'approach_broad',
    completedCount: 0,
    passedDownwind: false,
    easedSheet: false,
    wrongWayWarnMs: 0,
    lastHudSyncMs: 0,
  });
  const noviceApparentWindRef = useRef<{
    stage: NoviceApparentWindStageId;
    holdSec: number;
    lastHudSyncMs: number;
  }>({
    stage: 'trim_green',
    holdSec: 0,
    lastHudSyncMs: 0,
  });
  const noviceRightOfWayRef = useRef<{
    stage: NoviceRightOfWayStageId;
    aiRedX: number;
    aiRedZ: number;
    aiYellowX: number;
    aiYellowZ: number;
    lastHudSyncMs: number;
  }>({
    stage: 'navigate_traffic',
    aiRedX: 8,
    aiRedZ: -18,
    aiYellowX: 6,
    aiYellowZ: 22,
    lastHudSyncMs: 0,
  });
  const noviceBeachHazardsRef = useRef<{
    stage: NoviceBeachHazardsStageId;
    inSoftSand: boolean;
    lastHudSyncMs: number;
  }>({
    stage: 'slalom_clean',
    inSoftSand: false,
    lastHudSyncMs: 0,
  });
  const noviceFinalCourseRef = useRef<{
    stage: 'running' | 'completed';
    lap: number;
    targetMarkIdx: number;
    startMs: number;
    elapsedSec: number;
    lastHudSyncMs: number;
  }>({
    stage: 'running',
    lap: 1,
    targetMarkIdx: 1,
    startMs: 0,
    elapsedSec: 0,
    lastHudSyncMs: 0,
  });
  const noviceVoiceRef = useRef<NoviceVoiceOver | null>(null);

  // Reference & Personal Ghost mode state
  const [ghostMode, setGhostMode] = useState<GhostMode>('personal');
  const ghostModeRef = useRef<GhostMode>('personal');
  const [finalCourseGhostEnabled, setFinalCourseGhostEnabled] = useState<boolean>(true);
  const finalCourseGhostEnabledRef = useRef<boolean>(true);
  const cloudProfileHydratedUidRef = useRef<string | null>(null);

  // Multiplayer Race Mode state
  const [pilotName, setPilotName] = useState<string>(() => loadSavedPilotName());
  const pilotNameRef = useRef<string>(pilotName);
  const [initialInviteCode] = useState<string>(() => getInviteCodeFromUrl());
  const [raceLobbyOpen, setRaceLobbyOpen] = useState<boolean>(() => getInviteCodeFromUrl().length >= 3);
  const [mpRoom, setMpRoom] = useState<RaceRoomSnapshot | null>(null);
  const [mpLocalId, setMpLocalId] = useState<string | null>(null);
  const [mpConnecting, setMpConnecting] = useState<boolean>(false);
  const [mpTransport, setMpTransport] = useState<MultiplayerTransportKind>('offline');
  const [mpError, setMpError] = useState<string | null>(null);
  const [mpPublicRooms, setMpPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [mpLoadingPublicRooms, setMpLoadingPublicRooms] = useState<boolean>(false);
  const [mpLatestChat, setMpLatestChat] = useState<RaceChatMessage | null>(null);

  const mpClientRef = useRef<MultiplayerRaceClient | null>(null);
  const mpRoomRef = useRef<RaceRoomSnapshot | null>(null);
  const mpLocalIdRef = useRef<string | null>(null);
  const lastMpPhaseRef = useRef<string>('idle');
  const lastMpRoomCodeRef = useRef<string | null>(null);
  const lastMpCourseRef = useRef<string | null>(null);
  const lastMpCountdownEndRef = useRef<number | null>(null);
  const lastMpSettingsSigRef = useRef<string>('');
  const lastStandingsRefreshRef = useRef<number>(0);

  const gyroRef = useRef<MobileGyroController | null>(null);
  const uiModeRef = useRef<AppUiMode>(uiMode);
  const mobileControlModeRef = useRef<MobileControlMode>(mobileControlMode);

  useEffect(() => {
    ghostModeRef.current = ghostMode;
  }, [ghostMode]);

  useEffect(() => {
    finalCourseGhostEnabledRef.current = finalCourseGhostEnabled;
    if (
      uiModeRef.current === 'novice' &&
      novicePhaseRef.current === 'practice' &&
      noviceActivityRef.current === 'final_course' &&
      simRef.current
    ) {
      simRef.current.race.ghostEnabled = finalCourseGhostEnabled;
    }
  }, [finalCourseGhostEnabled]);

  useEffect(() => {
    pilotNameRef.current = pilotName;
  }, [pilotName]);

  useEffect(() => {
    customizationRef.current = customization;
  }, [customization]);

  useEffect(() => {
    activeSpotIdRef.current = activeSpotId;
  }, [activeSpotId]);

  useEffect(() => {
    localClubRecordsRef.current = localClubRecords;
  }, [localClubRecords]);

  useEffect(() => {
    isDailyChallengeRunRef.current = isDailyChallengeRun;
  }, [isDailyChallengeRun]);

  const {
    clubUser,
    clubUserRef,
    clubAuthBusy,
    clubAuthError,
    clubPublishStatus,
    setClubPublishStatus,
    publishScoreToClub,
    handleSignInGoogle,
    handleSignOutGoogle,
  } = useClubAuth({
    pilotNameRef,
    onAutoResolvePilotName: setPilotName,
  });

  const ensureAudioReadyOnGesture = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.unlock();
    if (!userManuallyMutedRef.current) {
      audio.setMuted(false);
      setSoundEnabled(true);
    }
  }, []);

  useEffect(() => {
    uiModeRef.current = uiMode;
    try {
      window.localStorage.setItem(UI_MODE_STORAGE_KEY, uiMode);
    } catch {
      // ignore storage errors
    }
  }, [uiMode]);

  useEffect(() => {
    mobileControlModeRef.current = mobileControlMode;
  }, [mobileControlMode]);

  useEffect(() => {
    gyroSettingsRef.current = gyroSettings;
    saveGyroCalibrationSettings(gyroSettings);
    gyroRef.current?.setSettings({
      sensitivity: gyroSettings.sensitivity,
      invertSteer: gyroSettings.invertSteer,
    });
  }, [gyroSettings]);

  const handleActivateGyro = useCallback(() => {
    if (!gyroRef.current) {
      gyroRef.current = new MobileGyroController({
        sensitivity: gyroSettingsRef.current.sensitivity,
        invertSteer: gyroSettingsRef.current.invertSteer,
        onStatusChange: (status) => {
          setGyroStatus(status);
        },
        onReading: (r) => {
          setGyroSteerDisplay(r.steer);
        },
      });
    } else {
      gyroRef.current.setSettings({
        sensitivity: gyroSettingsRef.current.sensitivity,
        invertSteer: gyroSettingsRef.current.invertSteer,
      });
    }
    // CRITICAL FOR iOS SAFARI: requestPermission() MUST run synchronously first
    // inside the user click handler before WakeLock touches user activation.
    void gyroRef.current.start().finally(() => {
      if (!showWelcomeRef.current) {
        wakeLockRef.current?.setWanted(true, 200);
      }
    });
  }, []);

  const handleCalibrateGyro = useCallback(() => {
    gyroRef.current?.calibrateNeutral();
  }, []);

  const handleResetGyroHorizontal = useCallback(() => {
    gyroRef.current?.resetNeutralToHorizontal();
  }, []);

  const handleChangeGyroSensitivity = useCallback((sensitivity: GyroSensitivityPreset) => {
    setGyroSettings((prev) => ({ ...prev, sensitivity }));
  }, []);

  const handleToggleGyroInvert = useCallback(() => {
    setGyroSettings((prev) => ({ ...prev, invertSteer: !prev.invertSteer }));
  }, []);

  // Keep screen awake whenever actively playing (prevents smartphone sleep during gyro driving!)
  useEffect(() => {
    const manager = new ScreenWakeLockManager();
    wakeLockRef.current = manager;
    return () => {
      manager.dispose();
      wakeLockRef.current = null;
    };
  }, []);

  useEffect(() => {
    // Defer slightly on start so iOS DeviceOrientationEvent.requestPermission() settles cleanly first
    wakeLockRef.current?.setWanted(!showWelcome, !showWelcome ? 450 : 0);
  }, [showWelcome]);

  // Apply chosen ride style (Débutant / Équilibré / Sport) to simulation realism & steering feel
  useEffect(() => {
    const sim = simRef.current;
    if (!sim) return;
    if (rideStyle === 'debutant') {
      sim.realismLevel = 0.22;
      sim.steerFeel = 'doux';
    } else if (rideStyle === 'sport') {
      sim.realismLevel = 0.82;
      sim.steerFeel = 'direct';
    } else {
      sim.realismLevel = 0.45;
      sim.steerFeel = 'fin';
    }
  }, [rideStyle]);

  // Apply wind choice preset (Vent réel / École 14 nds / Soutenu 22 nds)
  const handleChangeWindChoice = useCallback(
    (preset: WindChoicePreset) => {
      setWindChoice(preset);
      const sim = simRef.current;
      const w = weatherMap[activeSpotId];
      if (!sim || !w) return;
      if (preset === 'ecole_14') {
        setUsingTestBreeze(true);
        sim.wind.speedKts = 14;
        sim.wind.fromDeg = w.windFromDeg;
        sim.wind.turbulence = 0.25;
      } else if (preset === 'sport_22') {
        setUsingTestBreeze(true);
        sim.wind.speedKts = 22;
        sim.wind.fromDeg = w.windFromDeg;
        sim.wind.turbulence = 0.45;
      } else {
        setUsingTestBreeze(false);
        sim.wind.speedKts = Math.max(4, w.windKts);
        sim.wind.fromDeg = w.windFromDeg;
        sim.wind.turbulence = Math.min(0.65, Math.max(0.18, (w.gustsKts - w.windKts) / 16));
      }
    },
    [activeSpotId, weatherMap],
  );

  // Automatically stop gyro sensor when switching back to PC or Touch-only mode
  useEffect(() => {
    if (uiMode !== 'mobile' || mobileControlMode === 'touch') {
      gyroRef.current?.stop();
      setGyroStatus('idle');
      setGyroSteerDisplay(0);
    }
  }, [uiMode, mobileControlMode]);

  useEffect(() => {
    return () => {
      gyroRef.current?.stop();
    };
  }, []);

  const modalOpenRef = useRef<boolean>(false);

  useEffect(() => {
    modalOpenRef.current = leaderboardOpen || raceLobbyOpen || stageModalOpen;
  }, [leaderboardOpen, raceLobbyOpen, stageModalOpen]);

  useEffect(() => {
    if (stageModalOpen) {
      noviceVoiceRef.current?.stop();
      audioRef.current?.setPausedForModal(true);
    } else {
      audioRef.current?.setPausedForModal(false);
    }
  }, [stageModalOpen]);

  useEffect(() => {
    showWelcomeRef.current = showWelcome;
  }, [showWelcome]);

  useEffect(() => {
    activePanelRef.current = activePanel;
  }, [activePanel]);

  useEffect(() => {
    courseModeRef.current = courseMode;
  }, [courseMode]);

  useEffect(() => {
    activeMarkIdxRef.current = activeMarkIdx;
  }, [activeMarkIdx]);

  // Persist yacht customization
  useEffect(() => {
    try {
      window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(customization));
    } catch {
      // ignore storage quota errors
    }
  }, [customization]);

  // Persist user-imported per-spot 360° panoramas safely
  useEffect(() => {
    try {
      window.localStorage.setItem(PANORAMA_STORAGE_KEY, JSON.stringify(panoramasBySpot));
      setPanoramaStorageNotice(null);
    } catch {
      setPanoramaStorageNotice(
        'Panorama actif pour cette session (mémoire locale du navigateur pleine pour la sauvegarde permanente).',
      );
    }
  }, [panoramasBySpot]);

  // Sync per-spot 3D coastal landscape whenever the selected spot changes
  useEffect(() => {
    sceneRef.current?.syncSpotLandscape(activeSpotId);
  }, [activeSpotId]);

  const activeSpotPanorama = panoramasBySpot[activeSpotId] ?? null;
  const activePanoramaDataUrl = activeSpotPanorama?.dataUrl ?? null;

  // Load/clear custom 360° panorama texture only when spot or image URL changes
  useEffect(() => {
    const ctrl = sceneRef.current;
    if (!ctrl) return;
    if (activePanoramaDataUrl && activeSpotPanorama) {
      ctrl.setCustomPanorama(activePanoramaDataUrl, {
        rotationDeg: activeSpotPanorama.rotationDeg,
        horizonOffsetDeg: activeSpotPanorama.horizonOffsetDeg,
        hide3dReliefs: activeSpotPanorama.hide3dReliefs,
      });
    } else {
      ctrl.setCustomPanorama(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSpotId, activePanoramaDataUrl]);

  // Smooth real-time alignment updates without re-decoding the image texture
  useEffect(() => {
    const ctrl = sceneRef.current;
    if (!ctrl || !activeSpotPanorama) return;
    ctrl.updateCustomPanoramaTransform({
      rotationDeg: activeSpotPanorama.rotationDeg,
      horizonOffsetDeg: activeSpotPanorama.horizonOffsetDeg,
      hide3dReliefs: activeSpotPanorama.hide3dReliefs,
    });
  }, [
    activeSpotPanorama?.rotationDeg,
    activeSpotPanorama?.horizonOffsetDeg,
    activeSpotPanorama?.hide3dReliefs,
    activeSpotPanorama,
  ]);

  // Apply active spot wind + sand to simulation
  const syncSpotConditionsToSim = useCallback(
    (
      spotId: SpotId,
      wMap: Record<SpotId, SpotLiveWeather>,
      testBreeze: boolean,
      autoSand: boolean,
      manualSand: SandType,
    ) => {
      const sim = simRef.current;
      if (!sim) return;
      const w = wMap[spotId];
      if (!w) return;

      if (testBreeze) {
        sim.applyLiveSpotWind(15, 265, 20, 'sunny');
      } else {
        sim.applyLiveSpotWind(w.windKts, w.windFromDeg, w.gustsKts, w.atmosphere);
      }

      const targetSand = autoSand ? w.suggestedSand : manualSand;
      sim.setSandType(targetSand);
      setSandType(targetSand);
    },
    [],
  );

  // Initialize simulation + 3D Beach Scene once
  useEffect(() => {
    const container = viewportRef.current;
    if (!container) return;

    const sim = new LandYachtSimulation({
      onGatePassed: (lapCompleted, raceFinished, record) => {
        if (uiModeRef.current === 'novice') return;
        const s = simRef.current;
        if (!s) return;
        const marks = s.getActiveCourseMarks();
        activeMarkIdxRef.current = s.race.nextMarkIndex;
        setActiveMarkIdx(s.race.nextMarkIndex);
        sceneRef.current?.syncCourseMarks(marks, s.race.nextMarkIndex);

        const activeCourse = courseModeRef.current;
        const recKey = `${activeCourse}_${s.race.totalLaps}`;

        // Compute split delta vs saved personal best splits
        const splitIdx = currentRunSplitsRef.current.length;
        const elapsed = s.race.elapsedSec;
        currentRunSplitsRef.current.push(elapsed);
        const refSplits = bestSplitsRef.current[recKey];
        const refSplitSec = refSplits && splitIdx < refSplits.length ? refSplits[splitIdx] : null;
        const splitDelta = refSplitSec !== null ? elapsed - refSplitSec : null;
        const ahead = splitDelta !== null ? splitDelta <= 0 : null;
        const deltaStr =
          splitDelta !== null
            ? `${splitDelta <= 0 ? '-' : '+'}${Math.abs(splitDelta).toFixed(1)}s`
            : null;

        if (raceFinished) {
          const medal = computeChronoMedal(activeCourse, s.race.totalLaps, s.race.elapsedSec);
          audioRef.current?.playFinishFanfare(medal);
          vibrateFinish(medal !== 'none');

          if (mpRoomRef.current && mpClientRef.current) {
            mpClientRef.current.reportFinish(s.race.elapsedSec);
          }

          if (record) {
            const finalRecKey = `${record.courseId}_${s.race.totalLaps}`;
            const prev = chronoRecordsRef.current[finalRecKey];
            const beatRecord = !prev || record.timeSec < prev.timeSec;
            setIsNewBestChrono(beatRecord);
            if (beatRecord) {
              const updated: ChronoRecordsMap = {
                ...chronoRecordsRef.current,
                [finalRecKey]: record,
              };
              chronoRecordsRef.current = updated;
              setChronoRecords(updated);
              try {
                window.localStorage.setItem(CHRONO_STORAGE_KEY, JSON.stringify(updated));
              } catch {
                // ignore quota errors
              }
              const updatedSplits: BestSplitsMap = {
                ...bestSplitsRef.current,
                [finalRecKey]: [...currentRunSplitsRef.current],
              };
              bestSplitsRef.current = updatedSplits;
              try {
                window.localStorage.setItem(SPLITS_STORAGE_KEY, JSON.stringify(updatedSplits));
              } catch {
                // ignore quota errors
              }
            }

            // Update local Daily Challenge record if this was a Daily Challenge run
            const isDaily = isDailyChallengeRunRef.current;
            if (isDaily) {
              const cur = localClubRecordsRef.current;
              const prevDaily = cur.dailyBestByKey[dailyChallenge.dayKey];
              if (!prevDaily || record.timeSec < prevDaily.timeSec) {
                const nextRecords: LocalClubRecords = {
                  ...cur,
                  dailyBestByKey: {
                    ...cur.dailyBestByKey,
                    [dailyChallenge.dayKey]: {
                      timeSec: record.timeSec,
                      peakSpeedKmh: peakRaceSpeedRef.current,
                      medal,
                    },
                  },
                };
                localClubRecordsRef.current = nextRecords;
                setLocalClubRecords(nextRecords);
                saveLocalClubRecords(nextRecords);
              }
            }

            // Auto-publish to Club Leaderboard (if Daily Challenge, publish to BOTH Daily + Course!)
            const cust = customizationRef.current;
            const coursePayload: SubmitClubScoreInput = {
              pilotName: pilotNameRef.current,
              sailNumber: cust.sailNumber,
              hullColor: cust.hullColor,
              categoryKey: finalRecKey,
              mode: 'chrono',
              courseId: activeCourse,
              laps: s.race.totalLaps,
              timeSec: record.timeSec,
              peakSpeedKmh: peakRaceSpeedRef.current,
              twoWheelSec: 0,
              medal,
              spotId: activeSpotIdRef.current,
              windKts: s.wind.speedKts,
              dayKey: dailyChallenge.dayKey,
            };
            if (isDaily) {
              const dailyPayload: SubmitClubScoreInput = {
                ...coursePayload,
                categoryKey: dailyChallenge.categoryKey,
                mode: 'daily',
              };
              void publishScoreToClub(dailyPayload);
              if (clubUserRef.current?.emailVerified) {
                void submitClubScore(coursePayload).catch(() => {});
              } else {
                queuePendingClubScore(coursePayload);
              }
            } else {
              void publishScoreToClub(coursePayload);
            }
          }
        } else if (lapCompleted) {
          audioRef.current?.playSplitChime(ahead);
          vibrateBuoy(ahead);
          const isFinalLap = s.race.currentLap === s.race.totalLaps && s.race.totalLaps > 1;
          triggerMilestoneFlash(
            isFinalLap
              ? 'DERNIER TOUR !'
              : `TOUR ${s.race.currentLap}/${s.race.totalLaps}${deltaStr ? ` · ${deltaStr}` : ''}`,
            isFinalLap
              ? deltaStr
                ? `Écart record : ${deltaStr}`
                : 'Dernière boucle avant l’arrivée'
              : 'Cap sur la prochaine bouée',
            isFinalLap ? 'amber' : ahead === false ? 'amber' : 'emerald',
            1800,
          );
        } else {
          audioRef.current?.playSplitChime(ahead);
          vibrateBuoy(ahead);
          const nextMark = marks[s.race.nextMarkIndex];
          triggerMilestoneFlash(
            deltaStr ? `BOUÉE · ${deltaStr}` : 'BOUÉE VALIDÉE',
            nextMark ? `Cap sur ${nextMark.label}` : undefined,
            ahead === true ? 'emerald' : ahead === false ? 'amber' : 'sky',
            1350,
          );
        }
      },
      onBuoyHit: () => {
        audioRef.current?.playBuoyBump();
        vibrateBuoy(false);
        triggerMilestoneFlash(
          'BOUÉE TOUCHÉE',
          'Contourne juste à l’extérieur du cône',
          'amber',
          1050,
        );
      },
    });
    sim.assistSheet = false;
    sim.realismLevel = 0.45;
    sim.steerFeel = 'fin';
    sim.setYachtClass(customization.yachtClassId);
    sim.setSailSize(customization.sailSizeId);
    sim.tuning.hullColor = customization.hullColor;
    sim.tuning.sailPrimaryColor = customization.sailPrimaryColor;
    sim.tuning.sailAccentColor = customization.sailAccentColor;
    sim.tuning.pilotSailNumber = customization.sailNumber;
    sim.setSandType(sandType);
    // Pause yacht motion while admiring it on the Welcome screen (wind & ocean still animate!)
    sim.paused = true;
    simRef.current = sim;

    const audio = new SimAudioEngine();
    audio.setMuted(true);
    audioRef.current = audio;

    const controller = new BeachSceneController({
      container,
      simulation: sim,
      onTelemetry: (t) => {
        setTelemetry(t);
        if (t.race.phase === 'running' && t.speedKmh > peakRaceSpeedRef.current) {
          peakRaceSpeedRef.current = t.speedKmh;
          setPeakRaceSpeedKmh(t.speedKmh);
        }

        // Broadcast local kinematics & race progress when in a Multiplayer Race Room
        const room = mpRoomRef.current;
        const client = mpClientRef.current;
        const simInst = simRef.current;
        if (room && client && simInst) {
          const marks = getMarksForCourseMode(room.settings.courseMode);
          const markCount = Math.max(1, marks.length);
          const nextIdx = t.race.phase === 'running' ? t.race.nextMarkIndex : activeMarkIdxRef.current;
          const nextMark = marks[nextIdx] ?? marks[0];
          const distToNext = nextMark ? Math.hypot(t.x - nextMark.x, t.z - nextMark.z) : 0;
          const passedMarksInLap =
            nextIdx === 0 ? markCount - 1 : Math.max(0, nextIdx - 1);
          const progressScore =
            t.race.phase === 'running' || t.race.phase === 'finished'
              ? (t.race.currentLap - 1) * markCount * 1000 +
                passedMarksInLap * 1000 +
                Math.max(0, 900 - distToNext)
              : 0;

          const speedMs = t.speedKmh / 3.6;
          client.sendLocalState({
            x: t.x,
            z: t.z,
            vx: Math.sin(simInst.headingRad) * speedMs,
            vz: -Math.cos(simInst.headingRad) * speedMs,
            headingRad: simInst.headingRad,
            heelRad: simInst.heelRad,
            boomAngleRad: simInst.boomAngleRad,
            steerRad: simInst.steerRad,
            speedKmh: t.speedKmh,
            sheetTrim: t.effectiveSheetTrim,
            luffing: t.luffing,
            currentLap: t.race.currentLap,
            nextMarkIndex: nextIdx,
            progressScore,
          });

          // Feed active multiplayer rivals to live ISRR-2019 Art. 2.8 Orange Zone referee
          const myId = mpLocalIdRef.current;
          const rivals = room.players
            .filter((p) => p.id !== myId && p.connected !== false)
            .map((p) => ({
              id: p.id,
              name: p.name,
              x: p.x,
              z: p.z,
              speedMs: Math.hypot(p.vx, p.vz),
            }));
          simInst.updateOrangeZoneRivals(rivals);

          // Refresh live standings HUD gently ~3 Hz without thrashing React
          const nowMs = performance.now();
          if (nowMs - lastStandingsRefreshRef.current > 360) {
            lastStandingsRefreshRef.current = nowMs;
            const snap = client.getSnapshot();
            if (snap) {
              setMpRoom({ ...snap, players: snap.players.map((p) => ({ ...p })) });
            }
          }
        } else if (simInst) {
          simInst.updateOrangeZoneRivals([]);
        }

        // Countdown 3-2-1 audio + Android haptic ticks
        if (t.race.phase === 'countdown') {
          const n = Math.max(1, Math.ceil(t.race.countdownSec));
          if (n !== lastCountdownNumRef.current) {
            lastCountdownNumRef.current = n;
            audioRef.current?.playCountdownBeep(false);
            vibrateCountdownTick();
          }
        } else {
          lastCountdownNumRef.current = 0;
        }

        // Solo timed race countdown -> running flash ("TOP DÉPART !")
        if (
          prevSoloRacePhaseRef.current === 'countdown' &&
          t.race.phase === 'running'
        ) {
          audioRef.current?.playCountdownBeep(true);
          vibrateGo();
          if (!mpRoomRef.current) {
            triggerMilestoneFlash('TOP DÉPART !', 'C’est parti !', 'emerald', 1300);
          }
        }
        prevSoloRacePhaseRef.current = t.race.phase;

        // Speed Run 30s live countdown & finish detection
        if (speedRunActiveRef.current && !showWelcomeRef.current) {
          const nowMs = performance.now();
          const remSec = Math.max(0, (speedRunEndMsRef.current - nowMs) / 1000);
          if (t.speedKmh > speedRunPeakRef.current) {
            speedRunPeakRef.current = t.speedKmh;
          }
          if (remSec <= 3 && remSec > 0) {
            const tick = Math.ceil(remSec);
            if (tick !== speedRunLastBeepSecRef.current) {
              speedRunLastBeepSecRef.current = tick;
              audioRef.current?.playCountdownBeep(false);
              vibrateCountdownTick();
            }
          }
          if (remSec <= 0) {
            speedRunActiveRef.current = false;
            const finalPeak = Number(speedRunPeakRef.current.toFixed(1));
            const curRecs = localClubRecordsRef.current;
            const beatBest = finalPeak > curRecs.bestSpeed30Kmh;
            const bestSpeedKmh = beatBest ? finalPeak : curRecs.bestSpeed30Kmh;
            if (beatBest) {
              const nextRecs: LocalClubRecords = { ...curRecs, bestSpeed30Kmh: finalPeak };
              localClubRecordsRef.current = nextRecs;
              setLocalClubRecords(nextRecs);
              saveLocalClubRecords(nextRecs);
            }
            const medal = computeSpeed30Medal(finalPeak);
            audioRef.current?.playFinishFanfare(medal);
            vibrateFinish(medal !== 'none');
            setSpeedRunLive({ active: false, remainingSec: 0, peakSpeedKmh: finalPeak });
            setSpeedRunFinish({
              peakSpeedKmh: finalPeak,
              isNewBest: beatBest,
              bestSpeedKmh,
              windKts: t.trueWindKts,
            });
            const cust = customizationRef.current;
            void publishScoreToClub({
              pilotName: pilotNameRef.current,
              sailNumber: cust.sailNumber,
              hullColor: cust.hullColor,
              categoryKey: 'speed30',
              mode: 'speed30',
              courseId: 'free',
              laps: 1,
              timeSec: 30,
              peakSpeedKmh: finalPeak,
              twoWheelSec: 0,
              medal,
              spotId: activeSpotIdRef.current,
              windKts: t.trueWindKts,
              dayKey: dailyChallenge.dayKey,
            });
          } else if (nowMs - speedRunLastUiMsRef.current >= 90) {
            speedRunLastUiMsRef.current = nowMs;
            setSpeedRunLive({
              active: true,
              remainingSec: remSec,
              peakSpeedKmh: speedRunPeakRef.current,
            });
          }
        }

        // Ephemeral 2-Wheel Balance streak detector (zero HUD clutter when all 3 wheels are down!)
        if (!showWelcomeRef.current && t.race.phase !== 'countdown') {
          const nowMs = performance.now();
          const onTwoWheels = !t.capsized && Math.abs(t.heelDeg) >= 8 && t.speedKmh >= 8;
          if (onTwoWheels) {
            if (twoWheelStartMsRef.current === 0) {
              twoWheelStartMsRef.current = nowMs;
            }
            const streak = (nowMs - twoWheelStartMsRef.current) / 1000;
            twoWheelStreakRef.current = streak;
            if (nowMs - twoWheelLastUiMsRef.current >= 90) {
              twoWheelLastUiMsRef.current = nowMs;
              setTwoWheelActiveSec(streak);
            }
          } else if (twoWheelStartMsRef.current > 0) {
            const finishedStreak = Number(twoWheelStreakRef.current.toFixed(1));
            twoWheelStartMsRef.current = 0;
            twoWheelStreakRef.current = 0;
            setTwoWheelActiveSec(0);

            // Celebrate clean touchdown (no capsize!) when beating personal record >= 2.0s
            if (!t.capsized && finishedStreak >= 2.0) {
              const curRecs = localClubRecordsRef.current;
              if (finishedStreak > curRecs.bestTwoWheelSec) {
                const nextRecs: LocalClubRecords = {
                  ...curRecs,
                  bestTwoWheelSec: finishedStreak,
                };
                localClubRecordsRef.current = nextRecs;
                setLocalClubRecords(nextRecs);
                saveLocalClubRecords(nextRecs);
                audioRef.current?.playTwoWheelRecord();
                vibrateTwoWheelRecord();
                triggerMilestoneFlash(
                  `2 ROUES · ${finishedStreak.toFixed(1)}s !`,
                  'Nouveau record d’équilibre',
                  'amber',
                  1900,
                );
                const cust = customizationRef.current;
                const twMedal = computeTwoWheelMedal(finishedStreak);
                void publishScoreToClub({
                  pilotName: pilotNameRef.current,
                  sailNumber: cust.sailNumber,
                  hullColor: cust.hullColor,
                  categoryKey: 'twowheel',
                  mode: 'twowheel',
                  courseId: courseModeRef.current,
                  laps: 0,
                  timeSec: 0,
                  peakSpeedKmh: t.speedKmh,
                  twoWheelSec: finishedStreak,
                  medal: twMedal,
                  spotId: activeSpotIdRef.current,
                  windKts: t.trueWindKts,
                  dayKey: dailyChallenge.dayKey,
                });
              }
            }
          }
        }

        // In non-chrono free buoy sailing (Plage & Club ONLY — never in Découverte/École!),
        // advance active buoy highlight automatically + celebrate completed loop!
        const mode = courseModeRef.current;
        if (
          uiModeRef.current !== 'novice' &&
          mode !== 'free' &&
          t.race.phase === 'idle' &&
          !showWelcomeRef.current &&
          !speedRunActiveRef.current
        ) {
          if (t.speedKmh > freeLapPeakKmhRef.current) {
            freeLapPeakKmhRef.current = t.speedKmh;
          }
          const marks = getMarksForCourseMode(mode);
          const idx = activeMarkIdxRef.current;
          const target = marks[idx];
          if (target && freeMarkRoundingRef.current.update(marks, idx, t.x, t.z)) {
            const nextIdx = (idx + 1) % marks.length;
            activeMarkIdxRef.current = nextIdx;
            setActiveMarkIdx(nextIdx);
            sceneRef.current?.syncCourseMarks(marks, nextIdx);

            if (idx === 0) {
              // Completed a full loop back across the Start/Finish buoy!
              audioRef.current?.playFinishFanfare('bronze');
              vibrateFinish(true);
              const nowMs = performance.now();
              const lapSec =
                freeLapStartMsRef.current > 0
                  ? Math.max(1, (nowMs - freeLapStartMsRef.current) / 1000)
                  : 0;
              freeLapCountRef.current += 1;
              const presetName =
                COURSE_PRESETS.find((c) => c.id === mode)?.name ?? 'Parcours';
              setFreeLapFinish({
                courseName: presetName,
                lapNumber: freeLapCountRef.current,
                lapTimeSec: lapSec,
                peakSpeedKmh: freeLapPeakKmhRef.current,
              });

              // Also auto-publish completed free buoy loops as 1-lap chrono so EVERY course publishes automatically!
              if (lapSec >= 5) {
                const cust = customizationRef.current;
                const freeMedal = computeChronoMedal(mode, 1, lapSec);
                void publishScoreToClub({
                  pilotName: pilotNameRef.current,
                  sailNumber: cust.sailNumber,
                  hullColor: cust.hullColor,
                  categoryKey: `${mode}_1`,
                  mode: 'chrono',
                  courseId: mode,
                  laps: 1,
                  timeSec: lapSec,
                  peakSpeedKmh: freeLapPeakKmhRef.current,
                  twoWheelSec: 0,
                  medal: freeMedal,
                  spotId: activeSpotIdRef.current,
                  windKts: t.trueWindKts,
                  dayKey: dailyChallenge.dayKey,
                });
              }

              freeLapStartMsRef.current = nowMs;
              freeLapPeakKmhRef.current = t.speedKmh;
            } else {
              audioRef.current?.playSplitChime(null);
              vibrateBuoy(null);
              const nextMark = marks[nextIdx];
              triggerMilestoneFlash(
                'BOUÉE VALIDÉE',
                nextMark ? `Cap sur ${nextMark.label}` : undefined,
                'sky',
                1350,
              );
            }
          }
        }
      },
      onAudioStep: (t, dt) => audio.update(t, dt),
      onDragSteer: (steer) => {
        dragSteerRef.current = steer;
      },
    });
    controller.cameraMode = 'atelier';
    controller.welcomeOrbit = true;
    controller.showWindField = true;
    controller.showVectors = true;
    controller.syncSpotLandscape(activeSpotId);
    const initialPano = panoramasBySpot[activeSpotId];
    if (initialPano) {
      controller.setCustomPanorama(initialPano.dataUrl, {
        rotationDeg: initialPano.rotationDeg,
        horizonOffsetDeg: initialPano.horizonOffsetDeg,
        hide3dReliefs: initialPano.hide3dReliefs,
      });
    }
    if (uiModeRef.current !== 'novice') {
      controller.syncCourseMarks(
        getMarksForCourseMode(courseModeRef.current),
        activeMarkIdxRef.current,
      );
    }
    sceneRef.current = controller;

    // Continuous 60 Hz progressive keyboard/button input loop (realistic footbar feel!)
    let inputRaf = 0;
    let lastMs = performance.now();
    const stepInput = () => {
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastMs) / 1000));
      lastMs = now;

      const s = simRef.current;
      const inNoviceDemo =
        uiModeRef.current === 'novice' && novicePhaseRef.current === 'demo';
      const inNovicePractice =
        uiModeRef.current === 'novice' && novicePhaseRef.current === 'practice';

      if (s && inNoviceDemo) {
        if (noviceDemoPausedRef.current) {
          s.paused = true;
        } else {
          const stepSpec =
            NOVICE_DEMO_STEPS[noviceDemoStepRef.current] ?? NOVICE_DEMO_STEPS[0];
          const stepElapsedSec = (now - noviceDemoStepStartMsRef.current) / 1000;
          const auto = computeNoviceDemoAutopilot({
            stepId: stepSpec.id,
            stepElapsedSec,
            x: s.x,
            z: s.z,
            headingRad: s.headingRad,
            speedKmh: s.speedMs * 3.6,
          });
          s.paused = auto.paused;
          s.assistSheet = false;
          s.brakingToWind = false;
          s.input.steer = auto.steer;
          s.input.sheetTrim = auto.sheetTrim;

          if (now - noviceDemoLastHudSyncMsRef.current > 65) {
            noviceDemoLastHudSyncMsRef.current = now;
            setNoviceDemoControls({ steer: auto.steer, sheet: auto.sheetTrim });
          }

          const readyToAdvance =
            noviceDemoStepRef.current < NOVICE_DEMO_STEPS.length - 1 &&
            stepElapsedSec >= stepSpec.minDurationSec &&
            (noviceDemoVoiceDoneRef.current || stepElapsedSec >= stepSpec.maxDurationSec);

          if (readyToAdvance) {
            const nextIdx = noviceDemoStepRef.current + 1;
            noviceDemoStepRef.current = nextIdx;
            noviceDemoStepStartMsRef.current = now;
            noviceDemoVoiceDoneRef.current = false;
            setNoviceDemoStep(nextIdx);
            const nextSpec = NOVICE_DEMO_STEPS[nextIdx];
            if (nextSpec) {
              setCameraMode(nextSpec.camera);
              noviceVoiceRef.current?.speak(nextSpec.voiceText, {
                clipKey: `demo_${nextIdx}`,
                fallbackMs: nextSpec.minDurationSec * 1000,
                onEnd: () => {
                  noviceDemoVoiceDoneRef.current = true;
                },
              });
            }
          }
        }
      } else if (s && (!showWelcomeRef.current || inNovicePractice)) {
        const keys = keysRef.current;
        const left = keys.has('KeyQ') || keys.has('KeyA') || keys.has('ArrowLeft');
        const right = keys.has('KeyD') || keys.has('ArrowRight');
        const easeOut = keys.has('KeyZ') || keys.has('KeyW') || keys.has('ArrowUp');
        const sheetIn = keys.has('KeyS') || keys.has('ArrowDown');

        // Progressive footbar push on Q/D or arrow buttons (allows crisp 5° course tweaks!)
        const holdDir =
          buttonSteerRef.current !== 0
            ? buttonSteerRef.current
            : left && !right
              ? -1
              : right && !left
                ? 1
                : 0;

        if (holdDir !== 0) {
          s.brakingToWind = false;
          const isReversing = holdDir * keySteerRef.current < 0;
          const rampSpeed = isReversing ? 6.8 : 2.65;
          keySteerRef.current = Math.max(-1, Math.min(1, keySteerRef.current + holdDir * rampSpeed * dt));
        } else {
          // Smooth self-centering return when foot releases pedal
          const decay = Math.exp(-8.2 * dt);
          keySteerRef.current = Math.abs(keySteerRef.current) < 0.008 ? 0 : keySteerRef.current * decay;
        }

        const gyroReading =
          uiModeRef.current === 'mobile' && mobileControlModeRef.current !== 'touch'
            ? gyroRef.current?.getReading()
            : undefined;

        if (directSteerRef.current !== null) {
          s.input.steer = directSteerRef.current;
        } else if (dragSteerRef.current !== null) {
          s.input.steer = dragSteerRef.current;
        } else if (gyroReading?.hasSignal) {
          s.input.steer = gyroReading.steer;
        } else if (!s.brakingToWind) {
          s.input.steer = keySteerRef.current;
        }

        if (directSheetRef.current !== null) {
          s.assistSheet = false;
          s.brakingToWind = false;
          s.input.sheetTrim = directSheetRef.current;
        } else if (
          gyroReading?.hasSignal &&
          mobileControlModeRef.current === 'gyro_full' &&
          !s.assistSheet
        ) {
          s.brakingToWind = false;
          s.input.sheetTrim = gyroReading.sheetTrim;
        }

        if (easeOut || sheetIn) {
          directSheetRef.current = null;
          if (s.assistSheet) {
            s.assistSheet = false;
            setAssistSheet(false);
          }
          s.brakingToWind = false;
          const delta = (sheetIn ? 1 : -1) * dt * 0.78;
          s.input.sheetTrim = Math.max(0, Math.min(1, s.input.sheetTrim + delta));
        }

        // Evaluate Live Novice Practice Activities (1er Tour, Réflexe Rafale, Arrêt au Garage)
        if (inNovicePractice) {
          const activity = noviceActivityRef.current;
          const speedKmh = s.speedMs * 3.6;

          if (activity === 'first_lap') {
            const stage = novicePracticeStageRef.current;
            if (s.z < -22) {
              novicePracticeReachedTurnRef.current = true;
            }
            let nextStage: NovicePracticeStageId | null = null;
            if (stage === 'start_open' && speedKmh >= 9) {
              nextStage = 'sheet_accel';
            } else if (
              stage === 'sheet_accel' &&
              s.input.sheetTrim >= 0.52 &&
              speedKmh >= 20
            ) {
              nextStage = 'gybe_return';
            } else if (stage === 'gybe_return') {
              const headingSouth = Math.cos(s.headingRad) < -0.45; // returning toward Start (+Z)
              if (headingSouth && (novicePracticeReachedTurnRef.current || s.z < 20)) {
                nextStage = 'stop_upwind';
              }
            } else if (stage === 'stop_upwind') {
              const onReturnHalf = s.z > -5;
              const headingIntoWind = Math.abs(s.lastTrueWindRelDeg) < 52;
              const sheetReleased = s.input.sheetTrim <= 0.28;
              if (
                onReturnHalf &&
                ((speedKmh < 6.0 && headingIntoWind && sheetReleased) ||
                  (speedKmh < 2.8 && (headingIntoWind || sheetReleased)))
              ) {
                nextStage = 'completed';
              }
            }

            if (nextStage) {
              novicePracticeStageRef.current = nextStage;
              setNovicePracticeStage(nextStage);
              const spec = NOVICE_PRACTICE_STAGES[nextStage];
              noviceVoiceRef.current?.speak(spec.voiceHint);
            }
          } else if (activity === 'gust_reflex') {
            const gStage = noviceGustStageRef.current;
            const absHeelDeg = Math.abs(s.heelRad) * (180 / Math.PI);

            if (gStage === 'build_speed') {
              const elapsedSec = (now - noviceGustStartMsRef.current) / 1000;
              // Fire controlled surprise gust once rolling fast with sheet pulled in
              if (
                (elapsedSec >= 2.2 && speedKmh >= 19 && s.input.sheetTrim >= 0.52) ||
                (elapsedSec >= 6.0 && speedKmh >= 15 && s.input.sheetTrim >= 0.42)
              ) {
                s.manualGustKts = 16;
                noviceGustTriggeredMsRef.current = now;
                noviceGustWheelLiftedRef.current = absHeelDeg >= 6;
                noviceGustStageRef.current = 'gust_alert';
                setNoviceGustStage('gust_alert');
                noviceVoiceRef.current?.speak(NOVICE_GUST_STAGES.gust_alert.voiceHint);
              }
            } else if (gStage === 'gust_alert') {
              const gustAgeSec = (now - noviceGustTriggeredMsRef.current) / 1000;
              if (absHeelDeg >= 6 || gustAgeSec >= 0.45) {
                noviceGustWheelLiftedRef.current = true;
              }
              if (s.capsized) {
                s.manualGustKts = 0;
                noviceGustStageRef.current = 'capsized';
                setNoviceGustStage('capsized');
                noviceVoiceRef.current?.speak(NOVICE_GUST_STAGES.capsized.voiceHint);
              } else if (
                noviceGustWheelLiftedRef.current &&
                s.input.sheetTrim <= 0.28 &&
                absHeelDeg <= 5.5
              ) {
                s.manualGustKts = 0;
                noviceGustStageRef.current = 'saved';
                setNoviceGustStage('saved');
                noviceVoiceRef.current?.speak(NOVICE_GUST_STAGES.saved.voiceHint);
              } else if (s.input.sheetTrim > 0.3) {
                // Keep gust alive while student is still holding the sheet so the wheel lift stays unmistakable
                s.manualGustKts = Math.max(s.manualGustKts, 14.5);
              }
            }
          } else if (activity === 'two_wheels') {
            const twStage = noviceTwoWheelsStageRef.current;
            const absHeelDeg = Math.abs(s.heelRad) * (180 / Math.PI);

            if (twStage === 'build_lift' || twStage === 'balancing') {
              if (s.capsized) {
                noviceTwoWheelsStageRef.current = 'capsized';
                noviceTwoWheelsHoldSecRef.current = 0;
                noviceTwoWheelsDropGraceRef.current = 0;
                setNoviceTwoWheelsStage('capsized');
                setNoviceTwoWheelsHoldSec(0);
                setNoviceTwoWheelsHeelDeg(Math.round(absHeelDeg));
                noviceVoiceRef.current?.speak(NOVICE_TWO_WHEELS_STAGES.capsized.voiceHint);
              } else {
                if (twStage === 'build_lift' && absHeelDeg >= 7.0) {
                  noviceTwoWheelsStageRef.current = 'balancing';
                  noviceTwoWheelsHoldSecRef.current = 0;
                  noviceTwoWheelsDropGraceRef.current = 0;
                  setNoviceTwoWheelsStage('balancing');
                  noviceVoiceRef.current?.speak(NOVICE_TWO_WHEELS_STAGES.balancing.voiceHint);
                } else if (twStage === 'balancing') {
                  if (absHeelDeg >= 6.5) {
                    noviceTwoWheelsDropGraceRef.current = 0;
                    noviceTwoWheelsHoldSecRef.current = Math.min(
                      NOVICE_TWO_WHEELS_TARGET_SEC,
                      noviceTwoWheelsHoldSecRef.current + dt,
                    );
                    if (noviceTwoWheelsHoldSecRef.current >= NOVICE_TWO_WHEELS_TARGET_SEC) {
                      noviceTwoWheelsStageRef.current = 'validated';
                      setNoviceTwoWheelsStage('validated');
                      setNoviceTwoWheelsHoldSec(NOVICE_TWO_WHEELS_TARGET_SEC);
                      setNoviceTwoWheelsHeelDeg(Math.round(absHeelDeg));
                      vibrateTwoWheelRecord();
                      noviceVoiceRef.current?.speak(NOVICE_TWO_WHEELS_STAGES.validated.voiceHint);
                    }
                  } else {
                    noviceTwoWheelsDropGraceRef.current += dt;
                    if (noviceTwoWheelsDropGraceRef.current >= 0.45) {
                      noviceTwoWheelsHoldSecRef.current = Math.max(
                        0,
                        noviceTwoWheelsHoldSecRef.current - dt * 2.2,
                      );
                    }
                  }
                }

                if (now - noviceTwoWheelsLastHudSyncMsRef.current > 80) {
                  noviceTwoWheelsLastHudSyncMsRef.current = now;
                  setNoviceTwoWheelsHoldSec(noviceTwoWheelsHoldSecRef.current);
                  setNoviceTwoWheelsHeelDeg(Math.round(absHeelDeg));
                }
              }
            }
          } else if (activity === 'parking_garage') {
            const pStage = noviceParkingStageRef.current;
            const dx = s.x - NOVICE_PARKING_ZONE.x;
            const dz = s.z - NOVICE_PARKING_ZONE.z;
            const distM = Math.hypot(dx, dz);

            if (now - noviceParkingLastHudSyncMsRef.current > 110) {
              noviceParkingLastHudSyncMsRef.current = now;
              setNoviceParkingDistM(Math.round(distM));
            }

            if (pStage !== 'parked') {
              if (pStage === 'approach' && distM <= 36) {
                noviceParkingStageRef.current = 'brake_in_box';
                setNoviceParkingStage('brake_in_box');
                noviceVoiceRef.current?.speak(NOVICE_PARKING_STAGES.brake_in_box.voiceHint);
              }

              const inBox =
                Math.abs(dx) <= NOVICE_PARKING_ZONE.halfWidthM &&
                Math.abs(dz) <= NOVICE_PARKING_ZONE.halfLengthM;
              const headingIntoWind = Math.abs(s.lastTrueWindRelDeg) < 56;
              const sheetReleased = s.input.sheetTrim <= 0.3;

              if (inBox && speedKmh < 3.2 && (headingIntoWind || sheetReleased)) {
                noviceParkingStageRef.current = 'parked';
                noviceParkingFeedbackRef.current = 'none';
                setNoviceParkingStage('parked');
                setNoviceParkingFeedback('none');
                noviceVoiceRef.current?.speak(NOVICE_PARKING_STAGES.parked.voiceHint);
              } else if (
                s.z < NOVICE_PARKING_ZONE.z - 16 &&
                noviceParkingFeedbackRef.current !== 'overshot'
              ) {
                noviceParkingFeedbackRef.current = 'overshot';
                setNoviceParkingFeedback('overshot');
                noviceVoiceRef.current?.speak(
                  'Tu as dépassé le garage ! Appuie sur Recommencer et tourne face au vent un peu plus tôt pour anticiper l’élan.',
                );
              } else if (
                speedKmh < 1.2 &&
                s.z > NOVICE_PARKING_ZONE.z + 13 &&
                s.z < 58 &&
                noviceParkingFeedbackRef.current === 'none'
              ) {
                noviceParkingFeedbackRef.current = 'short';
                setNoviceParkingFeedback('short');
                noviceVoiceRef.current?.speak(
                  'Un peu trop court ! Repars au travers quelques mètres pour entrer entre les quatre plots.',
                );
              } else if (speedKmh > 6 && noviceParkingFeedbackRef.current === 'short') {
                noviceParkingFeedbackRef.current = 'none';
                setNoviceParkingFeedback('none');
              }
            }
          } else if (activity === 'final_course') {
            const fc = noviceFinalCourseRef.current;
            if (fc.stage === 'running') {
              const target =
                NOVICE_FINAL_COURSE_MARKS[fc.targetMarkIdx] ?? NOVICE_FINAL_COURSE_MARKS[1];
              const dx = target.x - s.x;
              const dz = target.z - s.z;
              const distM = Math.hypot(dx, dz);
              const elapsedSec = Math.max(0, (now - fc.startMs) / 1000);
              fc.elapsedSec = elapsedSec;
              s.customGhostTimeSec = elapsedSec;
              s.race.ghostEnabled = finalCourseGhostEnabledRef.current;

              const desiredHeading = Math.atan2(dx, -dz);
              let rel = desiredHeading - s.headingRad;
              while (rel > Math.PI) rel -= Math.PI * 2;
              while (rel < -Math.PI) rel += Math.PI * 2;
              const turnCue: 'left' | 'straight' | 'right' =
                rel < -0.22 ? 'left' : rel > 0.22 ? 'right' : 'straight';

              const captureRadius = target.radiusM + 2.5;
              if (distM <= captureRadius) {
                if (fc.targetMarkIdx === 1) {
                  fc.targetMarkIdx = 2;
                  sceneRef.current?.syncCourseMarks(NOVICE_FINAL_COURSE_MARKS, 2);
                  vibrateBuoy(null);
                  noviceVoiceRef.current?.speak(
                    'Bouée 1 validée ! Abats vers la dune pour la bouée 2 en choquant légèrement l’écoute.',
                  );
                } else if (fc.targetMarkIdx === 2) {
                  fc.targetMarkIdx = 0;
                  sceneRef.current?.syncCourseMarks(NOVICE_FINAL_COURSE_MARKS, 0);
                  vibrateBuoy(null);
                  noviceVoiceRef.current?.speak(
                    fc.lap < NOVICE_FINAL_COURSE_LAPS
                      ? 'Bouée 2 validée ! Remonte vers la porte pour boucler le premier tour.'
                      : 'Bouée 2 validée ! Dernière ligne droite vers la porte d’arrivée !',
                  );
                } else if (fc.targetMarkIdx === 0) {
                  if (fc.lap < NOVICE_FINAL_COURSE_LAPS) {
                    fc.lap += 1;
                    fc.targetMarkIdx = 1;
                    sceneRef.current?.syncCourseMarks(NOVICE_FINAL_COURSE_MARKS, 1);
                    vibrateBuoy(null);
                    noviceVoiceRef.current?.speak(
                      'Tour 1 terminé ! C’est parti pour le deuxième et dernier tour vers la bouée 1 côté mer.',
                    );
                  } else {
                    fc.stage = 'completed';
                    vibrateFinish(true);
                    noviceVoiceRef.current?.speak(
                      'Bravo ! Deux tours complets autour des trois bouées réussis ! Ton test final avant la plage est validé.',
                    );
                    setNoviceFinalCourseHud({
                      stage: 'completed',
                      lap: NOVICE_FINAL_COURSE_LAPS,
                      totalLaps: NOVICE_FINAL_COURSE_LAPS,
                      targetMarkIdx: 0,
                      targetLabel: target.label,
                      legTip: NOVICE_FINAL_COURSE_LEG_TIPS[0],
                      distM: 0,
                      elapsedSec,
                      turnCue: 'straight',
                    });
                  }
                }
              }

              if (fc.stage === 'running' && now - fc.lastHudSyncMs > 100) {
                fc.lastHudSyncMs = now;
                const activeMark =
                  NOVICE_FINAL_COURSE_MARKS[fc.targetMarkIdx] ?? NOVICE_FINAL_COURSE_MARKS[1];
                setNoviceFinalCourseHud({
                  stage: 'running',
                  lap: fc.lap,
                  totalLaps: NOVICE_FINAL_COURSE_LAPS,
                  targetMarkIdx: fc.targetMarkIdx,
                  targetLabel: activeMark.label,
                  legTip: NOVICE_FINAL_COURSE_LEG_TIPS[fc.targetMarkIdx] ?? '',
                  distM: Math.round(Math.hypot(activeMark.x - s.x, activeMark.z - s.z)),
                  elapsedSec,
                  turnCue,
                });
              }
            }
          } else if (activity === 'clean_start') {
            const cStage = noviceCleanStartStageRef.current;
            if (cStage === 'release_and_bear_away') {
              const overSheeted =
                s.speedMs < 1.5 && Math.abs(s.lastTrueWindRelDeg) <= 45 && s.input.sheetTrim > 0.46;
              if (overSheeted !== noviceCleanStartStallWarnRef.current) {
                noviceCleanStartStallWarnRef.current = overSheeted;
                setNoviceCleanStartStallWarn(overSheeted);
              }
              if (
                Math.abs(s.lastTrueWindRelDeg) >= 50 &&
                speedKmh >= 5.5 &&
                s.input.sheetTrim <= 0.48
              ) {
                noviceCleanStartStallWarnRef.current = false;
                setNoviceCleanStartStallWarn(false);
                noviceCleanStartStageRef.current = 'trim_and_accel';
                setNoviceCleanStartStage('trim_and_accel');
                noviceVoiceRef.current?.speak(NOVICE_CLEAN_START_STAGES.trim_and_accel.voiceHint);
              }
            } else if (cStage === 'trim_and_accel') {
              if (
                speedKmh >= 18 &&
                s.input.sheetTrim >= 0.42 &&
                s.lastSailFlow !== 'decroche'
              ) {
                noviceCleanStartStageRef.current = 'completed';
                setNoviceCleanStartStage('completed');
                vibrateFinish(true);
                noviceVoiceRef.current?.speak(NOVICE_CLEAN_START_STAGES.completed.voiceHint);
              }
            }
          } else if (activity === 'upwind_tack') {
            const uw = noviceUpwindRef.current;
            if (uw.stage !== 'completed') {
              const cosH = Math.cos(s.headingRad);
              if (speedKmh >= 4.0) {
                const newSign: 1 | -1 | 0 = cosH > 0.28 ? 1 : cosH < -0.28 ? -1 : 0;
                if (newSign !== 0 && newSign !== uw.tackSign) {
                  uw.tackSign = newSign;
                  uw.tackCount += 1;
                  setNoviceUpwindTackCount(uw.tackCount);
                  if (uw.stage === 'first_board') {
                    uw.stage = 'after_tack';
                    setNoviceUpwindTackStage('after_tack');
                    vibrateBuoy(null);
                    noviceVoiceRef.current?.speak(NOVICE_UPWIND_TACK_STAGES.after_tack.voiceHint);
                  }
                }
              }

              const distM = Math.hypot(NOVICE_UPWIND_MARK.x - s.x, NOVICE_UPWIND_MARK.z - s.z);
              if (now - uw.lastHudSyncMs > 110) {
                uw.lastHudSyncMs = now;
                setNoviceUpwindDistM(Math.round(distM));
              }

              if (distM <= NOVICE_UPWIND_MARK.radiusM + 3.0) {
                uw.stage = 'completed';
                setNoviceUpwindTackStage('completed');
                setNoviceUpwindDistM(0);
                vibrateFinish(true);
                noviceVoiceRef.current?.speak(NOVICE_UPWIND_TACK_STAGES.completed.voiceHint);
              }
            }
          } else if (activity === 'smooth_gybe') {
            const sg = noviceSmoothGybeRef.current;
            if (sg.stage !== 'completed' && sg.stage !== 'capsized') {
              const activeMarkIdx = sg.completedCount % NOVICE_SMOOTH_GYBE_MARKS.length;
              const targetMark = NOVICE_SMOOTH_GYBE_MARKS[activeMarkIdx];
              const turnSide: 'right' | 'left' = activeMarkIdx === 0 ? 'right' : 'left';
              const distToBuoyM = Math.hypot(s.x - targetMark.x, s.z - targetMark.z);
              const sheetOk = s.input.sheetTrim <= 0.62;
              const absHeelDeg = Math.abs(s.heelRad) * (180 / Math.PI);
              const wrongWayTack = sg.stage === 'gybe_through' && s.lastTrueWindRelDeg < 48;

              if (s.capsized) {
                sg.stage = 'capsized';
                setNoviceSmoothGybeStage('capsized');
                noviceVoiceRef.current?.speak(NOVICE_SMOOTH_GYBE_STAGES.capsized.voiceHint);
              } else if (sg.stage === 'approach_broad') {
                const nearBuoyZone =
                  distToBuoyM <= 34 ||
                  (activeMarkIdx === 0 ? s.z <= targetMark.z + 24 : s.z >= targetMark.z - 24);
                const startedBearingAway = s.lastTrueWindRelDeg >= 115 && distToBuoyM <= 54;
                if ((speedKmh >= 11 && nearBuoyZone) || startedBearingAway) {
                  sg.stage = 'gybe_through';
                  sg.passedDownwind = false;
                  sg.easedSheet = sheetOk;
                  setNoviceSmoothGybeStage('gybe_through');
                  noviceVoiceRef.current?.speak(
                    turnSide === 'right'
                      ? 'Bouée proche ! Choque un peu ton écoute et tourne large à droite côté dune pour passer dos au vent.'
                      : 'Bouée proche ! Choque un peu ton écoute et tourne large à gauche côté dune pour passer dos au vent.',
                  );
                }
              } else if (sg.stage === 'gybe_through') {
                if (sheetOk) sg.easedSheet = true;
                if (wrongWayTack && now - sg.wrongWayWarnMs > 7000) {
                  sg.wrongWayWarnMs = now;
                  noviceVoiceRef.current?.speak(
                    turnSide === 'right'
                      ? 'Attention, tu remontes face au vent ! Tourne à droite vers la dune pour garder le vent dans le dos.'
                      : 'Attention, tu remontes face au vent ! Tourne à gauche vers la dune pour garder le vent dans le dos.',
                  );
                }
                if (s.lastTrueWindRelDeg >= 142) {
                  sg.passedDownwind = true;
                  sg.stage = 'stabilize_exit';
                  setNoviceSmoothGybeStage('stabilize_exit');
                  noviceVoiceRef.current?.speak(
                    sg.easedSheet
                      ? 'Bien ! La bôme est passée, redresse progressivement au travers et reborde en douceur.'
                      : 'La bôme est passée ! Pense à choquer un peu plus au prochain empannage, puis redresse au travers.',
                  );
                }
              } else if (sg.stage === 'stabilize_exit') {
                if (sheetOk) sg.easedSheet = true;
                const onNewBoard =
                  activeMarkIdx === 0
                    ? Math.cos(s.headingRad) < -0.35
                    : Math.cos(s.headingRad) > 0.35;
                const outOfDownwind = s.lastTrueWindRelDeg <= 130 && s.lastTrueWindRelDeg >= 48;
                if (onNewBoard && outOfDownwind && speedKmh >= 6.5 && absHeelDeg < 27) {
                  sg.completedCount += 1;
                  sg.passedDownwind = false;
                  sg.easedSheet = false;
                  if (sg.completedCount >= NOVICE_SMOOTH_GYBE_TOTAL) {
                    sg.stage = 'completed';
                    setNoviceSmoothGybeStage('completed');
                    setNoviceSmoothGybeHud({
                      completedCount: NOVICE_SMOOTH_GYBE_TOTAL,
                      totalCount: NOVICE_SMOOTH_GYBE_TOTAL,
                      turnSide,
                      distToBuoyM: 0,
                      sheetOk: true,
                      wrongWayTack: false,
                      buoyLabel: targetMark.label,
                    });
                    vibrateFinish(true);
                    audioRef.current?.playFinishFanfare('gold');
                    noviceVoiceRef.current?.speak(NOVICE_SMOOTH_GYBE_STAGES.completed.voiceHint);
                  } else {
                    const nextIdx = sg.completedCount % NOVICE_SMOOTH_GYBE_MARKS.length;
                    const nextMark = NOVICE_SMOOTH_GYBE_MARKS[nextIdx];
                    const nextTurnSide: 'right' | 'left' = nextIdx === 0 ? 'right' : 'left';
                    sg.stage = 'approach_broad';
                    setNoviceSmoothGybeStage('approach_broad');
                    sceneRef.current?.syncCourseMarks(NOVICE_SMOOTH_GYBE_MARKS, nextIdx);
                    audioRef.current?.playGateChime(false);
                    setNoviceSmoothGybeHud({
                      completedCount: sg.completedCount,
                      totalCount: NOVICE_SMOOTH_GYBE_TOTAL,
                      turnSide: nextTurnSide,
                      distToBuoyM: Math.round(Math.hypot(s.x - nextMark.x, s.z - nextMark.z)),
                      sheetOk,
                      wrongWayTack: false,
                      buoyLabel: nextMark.label,
                    });
                    noviceVoiceRef.current?.speak(
                      sg.completedCount === 1
                        ? 'Empannage un sur trois validé ! Cap au sud vers la bouée bleue pour un empannage à gauche.'
                        : 'Empannage deux sur trois réussi ! Remonte au nord vers la bouée orange pour le troisième et dernier empannage à droite.',
                    );
                  }
                }
              }

              if (sg.stage !== 'completed' && now - sg.lastHudSyncMs > 90) {
                sg.lastHudSyncMs = now;
                const syncIdx = sg.completedCount % NOVICE_SMOOTH_GYBE_MARKS.length;
                const syncMark = NOVICE_SMOOTH_GYBE_MARKS[syncIdx];
                setNoviceSmoothGybeHud({
                  completedCount: sg.completedCount,
                  totalCount: NOVICE_SMOOTH_GYBE_TOTAL,
                  turnSide: syncIdx === 0 ? 'right' : 'left',
                  distToBuoyM: Math.round(Math.hypot(s.x - syncMark.x, s.z - syncMark.z)),
                  sheetOk,
                  wrongWayTack,
                  buoyLabel: syncMark.label,
                });
              }
            }
          } else if (activity === 'apparent_wind') {
            const aw = noviceApparentWindRef.current;
            if (aw.stage === 'trim_green') {
              if (speedKmh >= 18 && s.lastSailFlow === 'optimal' && !s.capsized) {
                aw.holdSec = Math.min(NOVICE_APPARENT_WIND_TARGET_SEC, aw.holdSec + dt);
                if (aw.holdSec >= NOVICE_APPARENT_WIND_TARGET_SEC) {
                  aw.stage = 'completed';
                  setNoviceApparentWindHoldSec(NOVICE_APPARENT_WIND_TARGET_SEC);
                  setNoviceApparentWindStage('completed');
                  vibrateFinish(true);
                  noviceVoiceRef.current?.speak(NOVICE_APPARENT_WIND_STAGES.completed.voiceHint);
                }
              }
              if (aw.stage === 'trim_green' && now - aw.lastHudSyncMs > 90) {
                aw.lastHudSyncMs = now;
                setNoviceApparentWindHoldSec(aw.holdSec);
              }
            }
          } else if (activity === 'right_of_way') {
            const row = noviceRightOfWayRef.current;
            if (row.stage === 'navigate_traffic') {
              // Move the 2 realistic 3D AI training yachts smoothly along the beach
              row.aiRedZ += 5.2 * dt; // Heading South (Starboard tack = Priority!)
              if (row.aiRedZ > 110) row.aiRedZ = -95;
              row.aiYellowZ -= 2.8 * dt; // Slow yacht ahead heading North
              if (row.aiYellowZ < -95) row.aiYellowZ = 45;

              const aiYachts: RacePlayerState[] = [
                {
                  id: 'ai_priority_red',
                  name: 'Prioritaire (Tribord)',
                  hullColor: '#dc2626',
                  sailPrimaryColor: '#ef4444',
                  sailAccentColor: '#fef2f2',
                  sailNumber: 'PRIO',
                  sailSizeId: '4.5',
                  x: row.aiRedX,
                  z: row.aiRedZ,
                  vx: 0,
                  vz: 5.2,
                  headingRad: Math.PI,
                  heelRad: 0.08,
                  boomAngleRad: -0.45,
                  steerRad: 0,
                  speedKmh: 19,
                  sheetTrim: 0.58,
                  luffing: false,
                  currentLap: 1,
                  nextMarkIndex: 0,
                  progressScore: 0,
                  isHost: false,
                  connected: true,
                  ready: true,
                  gridSlot: 0,
                  finished: false,
                  finishTimeSec: null,
                  seriesPoints: 0,
                  racesCompleted: 0,
                  wins: 0,
                  lastHeatRank: null,
                  lastUpdatedMs: now,
                },
                {
                  id: 'ai_slow_yellow',
                  name: 'Char lent',
                  hullColor: '#d97706',
                  sailPrimaryColor: '#f59e0b',
                  sailAccentColor: '#fffbeb',
                  sailNumber: 'LENT',
                  sailSizeId: '3.5',
                  x: row.aiYellowX,
                  z: row.aiYellowZ,
                  vx: 0,
                  vz: -2.8,
                  headingRad: 0,
                  heelRad: -0.04,
                  boomAngleRad: 0.55,
                  steerRad: 0,
                  speedKmh: 10,
                  sheetTrim: 0.42,
                  luffing: false,
                  currentLap: 1,
                  nextMarkIndex: 0,
                  progressScore: 0,
                  isHost: false,
                  connected: true,
                  ready: true,
                  gridSlot: 1,
                  finished: false,
                  finishTimeSec: null,
                  seriesPoints: 0,
                  racesCompleted: 0,
                  wins: 0,
                  lastHeatRank: null,
                  lastUpdatedMs: now,
                },
              ];
              sceneRef.current?.syncRemoteRacers(aiYachts, 'local_student');

              const distRed = Math.hypot(s.x - row.aiRedX, s.z - row.aiRedZ);
              const distYellow = Math.hypot(s.x - row.aiYellowX, s.z - row.aiYellowZ);
              const distGoal = Math.hypot(
                NOVICE_RIGHT_OF_WAY_GOAL.x - s.x,
                NOVICE_RIGHT_OF_WAY_GOAL.z - s.z,
              );

              if (now - row.lastHudSyncMs > 110) {
                row.lastHudSyncMs = now;
                setNoviceRightOfWayDistM(Math.round(distGoal));
              }

              if (distRed < 9.5 || distYellow < 9.5) {
                row.stage = 'near_miss';
                setNoviceRightOfWayStage('near_miss');
                vibrateBuoy(false);
                noviceVoiceRef.current?.speak(NOVICE_RIGHT_OF_WAY_STAGES.near_miss.voiceHint);
              } else if (distGoal <= NOVICE_RIGHT_OF_WAY_GOAL.radiusM + 3.0) {
                row.stage = 'completed';
                setNoviceRightOfWayStage('completed');
                setNoviceRightOfWayDistM(0);
                vibrateFinish(true);
                noviceVoiceRef.current?.speak(NOVICE_RIGHT_OF_WAY_STAGES.completed.voiceHint);
              }
            }
          } else if (activity === 'beach_hazards') {
            const bh = noviceBeachHazardsRef.current;
            if (bh.stage === 'slalom_clean') {
              let inSoftSand = false;
              let fault = false;
              for (const hz of NOVICE_BEACH_HAZARD_ZONES) {
                const d = Math.hypot(s.x - hz.x, s.z - hz.z);
                if (hz.kind === 'soft_sand') {
                  if (d < hz.radiusM) {
                    inSoftSand = true;
                    s.speedMs *= Math.max(0.92, 1 - dt * 1.45);
                  }
                } else if (d < hz.radiusM - 1.5) {
                  fault = true;
                }
              }

              if (inSoftSand !== bh.inSoftSand) {
                bh.inSoftSand = inSoftSand;
                setNoviceBeachHazardsInSoftSand(inSoftSand);
              }

              const distGoal = Math.hypot(
                NOVICE_BEACH_HAZARDS_GOAL.x - s.x,
                NOVICE_BEACH_HAZARDS_GOAL.z - s.z,
              );
              if (now - bh.lastHudSyncMs > 110) {
                bh.lastHudSyncMs = now;
                setNoviceBeachHazardsDistM(Math.round(distGoal));
              }

              if (fault) {
                bh.stage = 'zone_fault';
                setNoviceBeachHazardsStage('zone_fault');
                vibrateBuoy(false);
                noviceVoiceRef.current?.speak(NOVICE_BEACH_HAZARDS_STAGES.zone_fault.voiceHint);
              } else if (distGoal <= NOVICE_BEACH_HAZARDS_GOAL.radiusM + 3.0) {
                bh.stage = 'completed';
                setNoviceBeachHazardsStage('completed');
                setNoviceBeachHazardsDistM(0);
                setNoviceBeachHazardsInSoftSand(false);
                vibrateFinish(true);
                noviceVoiceRef.current?.speak(NOVICE_BEACH_HAZARDS_STAGES.completed.voiceHint);
              }
            }
          }
        }
      }

      inputRaf = requestAnimationFrame(stepInput);
    };
    inputRaf = requestAnimationFrame(stepInput);

    return () => {
      cancelAnimationFrame(inputRaf);
      controller.dispose();
      audio.dispose();
      sceneRef.current = null;
      audioRef.current = null;
      simRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Fetch live real-world wind for all French spots on mount (backed by server + browser cache)
  const loadLiveWeather = useCallback(
    async (autoPickBest: boolean, forceRefresh = false) => {
      setLoadingWeather(true);
      const fresh = await fetchAllSpotsLiveWeather({ forceRefresh });
      setWeatherMap(fresh);
      setLoadingWeather(false);

      if (uiModeRef.current === 'novice') {
        return;
      }

      if (autoPickBest) {
        // Prefer Lestrevet if it has decent wind (>= 9 kts), otherwise pick windiest ideal spot
        const lestrevetWind = fresh.lestrevet?.windKts ?? 0;
        const chosenId: SpotId = lestrevetWind >= 9 ? 'lestrevet' : pickBestWindSpot(fresh);
        setActiveSpotId(chosenId);
        setUsingTestBreeze(false);
        syncSpotConditionsToSim(chosenId, fresh, false, true, fresh[chosenId].suggestedSand);
        simRef.current?.resetForCurrentWind(!showWelcomeRef.current);
      } else {
        setActiveSpotId((curId) => {
          syncSpotConditionsToSim(curId, fresh, usingTestBreeze, autoSandBySpot, sandType);
          return curId;
        });
      }
    },
    [autoSandBySpot, sandType, syncSpotConditionsToSim, usingTestBreeze],
  );

  useEffect(() => {
    void loadLiveWeather(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync customization changes to simulation
  useEffect(() => {
    const sim = simRef.current;
    if (!sim) return;
    sim.setYachtClass(customization.yachtClassId);
    sim.setSailSize(customization.sailSizeId);
    sim.tuning.hullColor = customization.hullColor;
    sim.tuning.sailPrimaryColor = customization.sailPrimaryColor;
    sim.tuning.sailAccentColor = customization.sailAccentColor;
    sim.tuning.pilotSailNumber = customization.sailNumber;
  }, [customization]);

  // Sync camera, welcome showcase orbit, wind field, 3D sail vectors, 3D wind-rose, timeScale, and École upwind stop assist
  useEffect(() => {
    if (simRef.current) {
      simRef.current.noviceUpwindBrakeAssist = uiMode === 'novice';
    }
    if (sceneRef.current) {
      sceneRef.current.cameraMode = cameraMode;
      const inNoviceIntro = uiMode === 'novice' && novicePhase === 'intro';
      sceneRef.current.welcomeOrbit = (showWelcome && uiMode !== 'novice') || inNoviceIntro;
      sceneRef.current.showWindField = showWindField;
      sceneRef.current.showVectors = showSailVectors;
      sceneRef.current.showWindRose = uiMode === 'novice' && showWindRose;
      sceneRef.current.simTimeScale =
        uiMode === 'novice' && novicePhase === 'practice' && noviceActivity === 'wind_lab'
          ? simTimeScale
          : 1;
    }
  }, [
    cameraMode,
    noviceActivity,
    novicePhase,
    showSailVectors,
    showWelcome,
    showWindField,
    showWindRose,
    simTimeScale,
    uiMode,
  ]);

  const markSchoolModuleDone = useCallback((modId: SchoolModuleId) => {
    setSchoolProgress((prev) => {
      if (prev.completedModules[modId]) return prev;
      const next: SchoolProgressState = {
        ...prev,
        completedModules: { ...prev.completedModules, [modId]: true },
      };
      saveSchoolProgress(next);
      return next;
    });
  }, []);

  useEffect(() => {
    if (uiMode !== 'novice') return;
    if (novicePhase === 'demo' && noviceDemoStep >= NOVICE_DEMO_STEPS.length - 1) {
      markSchoolModuleDone('demo');
    }
  }, [markSchoolModuleDone, noviceDemoStep, novicePhase, uiMode]);

  useEffect(() => {
    if (uiMode !== 'novice' || novicePhase !== 'practice') return;
    if (noviceActivity === 'clean_start' && noviceCleanStartStage === 'completed') {
      markSchoolModuleDone('clean_start');
    } else if (noviceActivity === 'first_lap' && novicePracticeStage === 'completed') {
      markSchoolModuleDone('first_lap');
    } else if (noviceActivity === 'gust_reflex' && noviceGustStage === 'saved') {
      markSchoolModuleDone('gust_reflex');
    } else if (noviceActivity === 'parking_garage' && noviceParkingStage === 'parked') {
      markSchoolModuleDone('parking_garage');
    } else if (noviceActivity === 'upwind_tack' && noviceUpwindTackStage === 'completed') {
      markSchoolModuleDone('upwind_tack');
    } else if (noviceActivity === 'smooth_gybe' && noviceSmoothGybeStage === 'completed') {
      markSchoolModuleDone('smooth_gybe');
    } else if (noviceActivity === 'apparent_wind' && noviceApparentWindStage === 'completed') {
      markSchoolModuleDone('apparent_wind');
    } else if (noviceActivity === 'two_wheels' && noviceTwoWheelsStage === 'validated') {
      markSchoolModuleDone('two_wheels');
    } else if (noviceActivity === 'right_of_way' && noviceRightOfWayStage === 'completed') {
      markSchoolModuleDone('right_of_way');
    } else if (noviceActivity === 'beach_hazards' && noviceBeachHazardsStage === 'completed') {
      markSchoolModuleDone('beach_hazards');
    } else if (noviceActivity === 'final_course' && noviceFinalCourseHud.stage === 'completed') {
      const finishedSec = Math.max(5, Math.round(noviceFinalCourseHud.elapsedSec * 10) / 10);
      setSchoolProgress((prev) => {
        const bestSec =
          prev.bestFinalCourseSec === null
            ? finishedSec
            : Math.min(prev.bestFinalCourseSec, finishedSec);
        if (prev.completedModules.final_course && prev.bestFinalCourseSec === bestSec) {
          return prev;
        }
        const next: SchoolProgressState = {
          ...prev,
          completedModules: { ...prev.completedModules, final_course: true },
          bestFinalCourseSec: bestSec,
        };
        saveSchoolProgress(next);
        return next;
      });
    }
  }, [
    markSchoolModuleDone,
    noviceActivity,
    noviceApparentWindStage,
    noviceBeachHazardsStage,
    noviceCleanStartStage,
    noviceFinalCourseHud.elapsedSec,
    noviceFinalCourseHud.stage,
    noviceGustStage,
    noviceParkingStage,
    novicePhase,
    novicePracticeStage,
    noviceRightOfWayStage,
    noviceSmoothGybeStage,
    noviceTwoWheelsStage,
    noviceUpwindTackStage,
    uiMode,
  ]);

  // Initialize live School Classroom / Stage WebSocket client + handle ?stage=XXXXXX & ?admin=1 deep links
  useEffect(() => {
    const client = new SchoolStageClient();
    stageClientRef.current = client;
    const unsub = client.subscribe((next) => {
      setStageState(next);
    });

    const params = new URLSearchParams(window.location.search);
    const rawStageParam = params.get('stage');
    const urlCode = rawStageParam ? sanitizeStageCode(rawStageParam) : '';
    const openAdminParam = params.get('admin') === '1' || params.get('moniteur') === '1';

    if (openAdminParam) {
      setUiMode('novice');
      setShowWelcome(false);
      setStageModalDefaultMode('admin');
      setStageModalOpen(true);
      try {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete('admin');
        cleanUrl.searchParams.delete('moniteur');
        window.history.replaceState({}, '', cleanUrl.toString());
      } catch {
        // ignore history error
      }
    } else if (urlCode.length >= 4) {
      setStageUrlCode(urlCode);
      setStageModalDefaultMode('student');
      setUiMode('novice');
      setShowWelcome(false);
      setStageModalOpen(true);
      try {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete('stage');
        window.history.replaceState({}, '', cleanUrl.toString());
      } catch {
        // ignore history error
      }
    } else {
      const hostCreds = loadPersistedHostCredentials();
      if (hostCreds) {
        client.resumeHost(hostCreds.code, hostCreds.hostToken);
      } else {
        const studentCreds = loadPersistedStudentSession();
        if (studentCreds) {
          const initialProgress = loadSchoolProgress();
          client.joinAsStudent({
            code: studentCreds.code,
            name: initialProgress.studentName || studentCreds.name,
            currentActivity: 'intro',
            completedModules: initialProgress.completedModules,
            bestQuizScore: initialProgress.bestQuizScore,
            bestFinalCourseSec: initialProgress.bestFinalCourseSec,
          });
        }
      }
    }

    return () => {
      unsub();
      client.disconnect();
      stageClientRef.current = null;
    };
  }, []);

  // Load instructor RBAC allowlist & saved permanent Firestore stages whenever signed in with Google
  const refreshCloudStages = useCallback(async () => {
    if (!clubUser?.emailVerified) {
      setCloudStages([]);
      return;
    }
    setLoadingCloudStages(true);
    try {
      const list = await listInstructorCloudStages();
      setCloudStages(list);
    } catch {
      setCloudStages([]);
    } finally {
      setLoadingCloudStages(false);
    }
  }, [clubUser?.emailVerified]);

  const refreshInstructorsList = useCallback(async () => {
    if (!clubUser?.emailVerified) {
      setInstructorsList([]);
      return;
    }
    setLoadingInstructors(true);
    try {
      const list = await listClubInstructors();
      setInstructorsList(list);
    } catch {
      setInstructorsList([]);
    } finally {
      setLoadingInstructors(false);
    }
  }, [clubUser?.emailVerified]);

  useEffect(() => {
    let cancelled = false;
    if (!clubUser?.emailVerified) {
      setIsAuthorizedInstructor(false);
      setCheckingInstructorAccess(false);
      setCloudStages([]);
      setInstructorsList([]);
      setActiveCloudHostCode(null);
      return;
    }
    setCheckingInstructorAccess(true);
    void checkCurrentUserInstructorAccess()
      .then((access) => {
        if (cancelled) return;
        setIsAuthorizedInstructor(access.isInstructor);
        setCheckingInstructorAccess(false);
        if (access.isInstructor) {
          void refreshCloudStages();
          void refreshInstructorsList();
        } else {
          setCloudStages([]);
          setInstructorsList([]);
          setActiveCloudHostCode(null);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setIsAuthorizedInstructor(false);
        setCheckingInstructorAccess(false);
      });
    return () => {
      cancelled = true;
    };
  }, [clubUser, refreshCloudStages, refreshInstructorsList]);

  // Auto-resume a persisted Cloud Student Stage across reloads (works with or without Google login)
  useEffect(() => {
    if (activeCloudStudentStage || activeCloudHostCode) return;
    try {
      const savedCode = window.localStorage.getItem('cvbm_cloud_stage_student_code_v1');
      if (!savedCode) return;
      void lookupCloudStage(savedCode).then((found) => {
        if (found) {
          setActiveCloudStudentStage(found);
        } else {
          window.localStorage.removeItem('cvbm_cloud_stage_student_code_v1');
        }
      });
    } catch {
      // ignore storage errors
    }
  }, [activeCloudHostCode, activeCloudStudentStage]);

  // Live Firestore subscription for instructor hosting a permanent Cloud Stage
  useEffect(() => {
    if (!activeCloudHostCode || !clubUser?.emailVerified) {
      setCloudHostSnapshot(null);
      return;
    }
    const unsub = subscribeInstructorCloudStage(
      activeCloudHostCode,
      (snap) => {
        setCloudHostSnapshot(snap);
      },
      (msg) => setCloudStageError(msg),
    );
    return unsub;
  }, [activeCloudHostCode, clubUser?.emailVerified]);

  // Live Firestore subscription for student connected to a permanent Cloud Stage (receives directives)
  useEffect(() => {
    if (!activeCloudStudentStage?.code) return;
    const targetCode = activeCloudStudentStage.code;
    const unsub = subscribeStudentCloudStage(targetCode, (nextSummary) => {
      if (!nextSummary || !nextSummary.isOpen) {
        setActiveCloudStudentStage(null);
        try {
          window.localStorage.removeItem('cvbm_cloud_stage_student_code_v1');
        } catch {
          // ignore
        }
        return;
      }
      setActiveCloudStudentStage((prev) => {
        if (prev && prev.activeDirective !== nextSummary.activeDirective && nextSummary.activeDirective) {
          setCloudStudentDirectiveSeq((seq) => seq + 1);
        }
        return nextSummary;
      });
    });
    return unsub;
  }, [activeCloudStudentStage?.code]);

  const mergeRemoteSubmissionLocally = useCallback((remote: StudentCloudSubmissionSummary) => {
    setSchoolProgress((prev) => {
      let changed = false;
      const nextMods = { ...prev.completedModules };
      for (const [k, v] of Object.entries(remote.completedModules) as Array<[SchoolModuleId, boolean]>) {
        if (v && !nextMods[k]) {
          nextMods[k] = true;
          changed = true;
        }
      }
      const nextQuiz =
        remote.bestQuizScore !== null &&
        (prev.bestQuizScore === null || remote.bestQuizScore > prev.bestQuizScore)
          ? remote.bestQuizScore
          : prev.bestQuizScore;
      if (nextQuiz !== prev.bestQuizScore) changed = true;
      const nextCourse =
        remote.bestFinalCourseSec !== null &&
        (prev.bestFinalCourseSec === null || remote.bestFinalCourseSec < prev.bestFinalCourseSec)
          ? remote.bestFinalCourseSec
          : prev.bestFinalCourseSec;
      if (nextCourse !== prev.bestFinalCourseSec) changed = true;
      const nextName =
        !prev.studentName.trim() && remote.studentName && remote.studentName !== 'Élève'
          ? remote.studentName
          : prev.studentName;
      if (nextName !== prev.studentName) changed = true;

      if (!changed) return prev;
      const next: SchoolProgressState = {
        ...prev,
        studentName: nextName,
        completedModules: nextMods,
        bestQuizScore: nextQuiz,
        bestFinalCourseSec: nextCourse,
      };
      saveSchoolProgress(next);
      return next;
    });
  }, []);

  // Hydrate previously saved Cloud progress down to this device when a student signs in or rejoins a guest-enabled school stage
  useEffect(() => {
    const code = activeCloudStudentStage?.code;
    const allowGuest = Boolean(activeCloudStudentStage?.allowGuestTracking);
    if (!code || (!clubUser?.emailVerified && !allowGuest)) return;
    let cancelled = false;
    void fetchStudentCloudSubmission(code, { allowGuest }).then((remote) => {
      if (!cancelled && remote) {
        mergeRemoteSubmissionLocally(remote);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [
    activeCloudStudentStage?.allowGuestTracking,
    activeCloudStudentStage?.code,
    clubUser?.emailVerified,
    clubUser?.uid,
    mergeRemoteSubmissionLocally,
  ]);

  // Sync student preparation progress to Live WebSocket AND/OR permanent Firestore Cloud Stage
  useEffect(() => {
    let currentActivity: StageStudentActivity = 'intro';
    if (uiMode === 'novice') {
      if (novicePhase === 'demo') currentActivity = 'demo';
      else if (novicePhase === 'practice') currentActivity = noviceActivity;
    }

    const client = stageClientRef.current;
    if (client && stageState.role === 'student') {
      client.syncStudentProgress({
        name: schoolProgress.studentName || undefined,
        currentActivity,
        completedModules: schoolProgress.completedModules,
        bestQuizScore: schoolProgress.bestQuizScore,
        bestFinalCourseSec: schoolProgress.bestFinalCourseSec,
      });
    }

    if (
      !activeCloudStudentStage ||
      (!clubUser?.emailVerified && !activeCloudStudentStage.allowGuestTracking)
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      void upsertStudentCloudSubmission({
        stage: activeCloudStudentStage,
        studentName:
          schoolProgress.studentName.trim() || clubUser?.displayName?.split(' ')[0] || 'Élève',
        currentActivity,
        completedModules: schoolProgress.completedModules,
        bestQuizScore: schoolProgress.bestQuizScore,
        bestFinalCourseSec: schoolProgress.bestFinalCourseSec,
      })
        .then((merged) => mergeRemoteSubmissionLocally(merged))
        .catch(() => {
          // Non-blocking background sync; retries on next state change
        });
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [
    activeCloudStudentStage,
    clubUser,
    mergeRemoteSubmissionLocally,
    noviceActivity,
    novicePhase,
    schoolProgress.bestFinalCourseSec,
    schoolProgress.bestQuizScore,
    schoolProgress.completedModules,
    schoolProgress.studentName,
    stageState.role,
    uiMode,
  ]);

  // Initialize & dispose French Voice-Over narrator for Version Découverte
  useEffect(() => {
    const narrator = new NoviceVoiceOver();
    noviceVoiceRef.current = narrator;
    return () => {
      narrator.dispose();
      noviceVoiceRef.current = null;
    };
  }, []);

  const { voiceClips, handleSaveVoiceClip, handleDeleteVoiceClip } = useVoiceClips(noviceVoiceRef);

  useEffect(() => {
    novicePhaseRef.current = novicePhase;
  }, [novicePhase]);

  useEffect(() => {
    noviceDemoStepRef.current = noviceDemoStep;
  }, [noviceDemoStep]);

  useEffect(() => {
    noviceDemoPausedRef.current = noviceDemoPaused;
  }, [noviceDemoPaused]);

  useEffect(() => {
    novicePracticeStageRef.current = novicePracticeStage;
  }, [novicePracticeStage]);

  const prepareNoviceBeachScene = useCallback((pausedAtStart: boolean) => {
    const sim = simRef.current;
    if (sim) {
      sim.stopRace();
      sim.customGhostTimeSec = null;
      sim.terrainId = 'beach_smooth';
      sim.sandType = 'lisse';
      sim.wind = {
        ...sim.wind,
        speedKts: NOVICE_WIND_KTS,
        fromDeg: NOVICE_WIND_FROM_DEG,
        mode: 'regulier',
        turbulence: 0.08,
        dirShiftDeg: 0,
        offshoreShadow: false,
        atmosphere: 'sunny',
      };
      sim.realismLevel = 0.25;
      sim.assistSheet = false;
      sim.brakingToWind = false;
      sim.manualGustKts = 0;
      sim.resetPosition(
        NOVICE_START_POSE.x,
        NOVICE_START_POSE.z,
        NOVICE_START_POSE.headingRad,
        !pausedAtStart,
      );
      sim.input.steer = 0;
      sim.input.sheetTrim = 0.3;
      sim.paused = pausedAtStart;
    }
    setShowWindField(true);
    setShowSailVectors(true);
    freeMarkRoundingRef.current.reset();
    sceneRef.current?.syncSpotLandscape('lestrevet');
    sceneRef.current?.syncCourseMarks(NOVICE_COURSE_MARKS, 1);
    sceneRef.current?.syncStopZone(null);
    sceneRef.current?.syncHazardZones([]);
    if (!mpRoomRef.current) {
      sceneRef.current?.syncRemoteRacers([], null);
    }
  }, []);

  // If the user reloaded directly into Version Découverte, prepare the beginner beach scene immediately
  useEffect(() => {
    if (uiModeRef.current === 'novice') {
      setShowWelcome(false);
      prepareNoviceBeachScene(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleEnterNoviceMode = useCallback(() => {
    noviceVoiceRef.current?.stop();
    directSteerRef.current = null;
    directSheetRef.current = null;
    setUiMode('novice');
    setShowWelcome(false);
    setActivePanel('play');
    setNovicePhase('intro');
    novicePhaseRef.current = 'intro';
    setNoviceDemoPaused(false);
    noviceDemoPausedRef.current = false;
    setCameraMode('atelier');
    prepareNoviceBeachScene(true);
  }, [prepareNoviceBeachScene]);

  const handleJumpNoviceDemoStep = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(NOVICE_DEMO_STEPS.length - 1, index));
      const spec = NOVICE_DEMO_STEPS[clamped];
      noviceVoiceRef.current?.unlockOnGesture();

      // Re-position yacht coherently when jumping backward or directly into a chapter
      const sim = simRef.current;
      if (sim) {
        if (clamped <= 2) {
          prepareNoviceBeachScene(clamped < 2);
        } else if (clamped === 3) {
          prepareNoviceBeachScene(false);
          sim.resetPosition(6, 26, 0, true);
          sim.speedMs = 4.2;
          sim.input.sheetTrim = 0.38;
        } else if (clamped === 4) {
          prepareNoviceBeachScene(false);
          sim.resetPosition(1.5, -50, 0, true);
          sim.speedMs = 8.4;
          sim.input.sheetTrim = 0.72;
        } else if (clamped === 5) {
          prepareNoviceBeachScene(false);
          sim.resetPosition(46, 8, Math.PI, true);
          sim.speedMs = 7.4;
          sim.input.sheetTrim = 0.56;
        } else if (clamped === 6) {
          prepareNoviceBeachScene(false);
          sim.resetPosition(24, 58, -Math.PI * 0.5, false);
          sim.speedMs = 0;
          sim.input.sheetTrim = 0;
        }
      }

      noviceDemoStepRef.current = clamped;
      noviceDemoStepStartMsRef.current = performance.now();
      noviceDemoVoiceDoneRef.current = false;
      setNoviceDemoStep(clamped);
      setNoviceDemoPaused(false);
      noviceDemoPausedRef.current = false;
      setCameraMode(spec.camera);

      noviceVoiceRef.current?.speak(spec.voiceText, {
        clipKey: `demo_${clamped}`,
        fallbackMs: spec.minDurationSec * 1000,
        onEnd: () => {
          noviceDemoVoiceDoneRef.current = true;
        },
      });
    },
    [prepareNoviceBeachScene],
  );

  const handleStartNoviceDemo = useCallback(() => {
    noviceVoiceRef.current?.unlockOnGesture();
    ensureAudioReadyOnGesture();
    setShowWelcome(false);
    setNovicePhase('demo');
    novicePhaseRef.current = 'demo';
    handleJumpNoviceDemoStep(0);
  }, [ensureAudioReadyOnGesture, handleJumpNoviceDemoStep]);

  const handleStartNovicePractice = useCallback(
    (activity: NoviceActivityId = 'first_lap') => {
      noviceVoiceRef.current?.unlockOnGesture();
      ensureAudioReadyOnGesture();
      directSteerRef.current = null;
      directSheetRef.current = null;
      setShowWelcome(false);
      setNovicePhase('practice');
      novicePhaseRef.current = 'practice';
      setNoviceActivity(activity);
      noviceActivityRef.current = activity;
      setNoviceDemoPaused(false);
      noviceDemoPausedRef.current = false;
      setCameraMode('haute');
      prepareNoviceBeachScene(false);

      const sim = simRef.current;
      if (activity === 'first_lap') {
        novicePracticeReachedTurnRef.current = false;
        novicePracticeStageRef.current = 'start_open';
        setNovicePracticeStage('start_open');
        noviceVoiceRef.current?.speak(NOVICE_PRACTICE_STAGES.start_open.voiceHint, {
          clipKey: 'first_lap',
        });
      } else if (activity === 'gust_reflex') {
        if (sim) {
          sim.resetPosition(6, 94, 0, true);
          sim.input.sheetTrim = 0.45;
          sim.speedMs = 4.8;
        }
        noviceGustStartMsRef.current = performance.now();
        noviceGustTriggeredMsRef.current = 0;
        noviceGustWheelLiftedRef.current = false;
        noviceGustStageRef.current = 'build_speed';
        setNoviceGustStage('build_speed');
        sceneRef.current?.syncCourseMarks([], 0);
        sceneRef.current?.syncStopZone(null);
        noviceVoiceRef.current?.speak(NOVICE_GUST_STAGES.build_speed.voiceHint, {
          clipKey: 'gust_reflex',
        });
      } else if (activity === 'two_wheels') {
        setCameraMode('char');
        if (sim) {
          // Adapt breeze smoothly if student rigged a smaller sail so 2-wheel lift always sits right in the sweet spot
          const sailScale = Math.sqrt(4.5 / Math.max(2.4, sim.tuning.sailAreaM2));
          const drillWindKts = Math.min(26, Math.round(20.5 * sailScale * 2) / 2);
          sim.wind = {
            ...sim.wind,
            speedKts: drillWindKts,
            fromDeg: NOVICE_WIND_FROM_DEG,
            mode: 'regulier',
            turbulence: 0.06,
          };
          sim.realismLevel = 0.42;
          sim.resetPosition(6, 94, 0, true);
          sim.input.sheetTrim = 0.52;
          sim.speedMs = 6.2;
        }
        noviceTwoWheelsStageRef.current = 'build_lift';
        noviceTwoWheelsHoldSecRef.current = 0;
        noviceTwoWheelsDropGraceRef.current = 0;
        noviceTwoWheelsLastHudSyncMsRef.current = 0;
        setNoviceTwoWheelsStage('build_lift');
        setNoviceTwoWheelsHoldSec(0);
        setNoviceTwoWheelsHeelDeg(0);
        sceneRef.current?.syncCourseMarks([], 0);
        sceneRef.current?.syncStopZone(null);
        noviceVoiceRef.current?.speak(NOVICE_TWO_WHEELS_STAGES.build_lift.voiceHint, {
          clipKey: 'two_wheels',
        });
      } else if (activity === 'parking_garage') {
        if (sim) {
          sim.resetPosition(6, 74, 0, true);
          sim.input.sheetTrim = 0.42;
          sim.speedMs = 4.6;
        }
        noviceParkingStageRef.current = 'approach';
        noviceParkingFeedbackRef.current = 'none';
        setNoviceParkingStage('approach');
        setNoviceParkingFeedback('none');
        setNoviceParkingDistM(Math.round(Math.hypot(6 - NOVICE_PARKING_ZONE.x, 74 - NOVICE_PARKING_ZONE.z)));
        sceneRef.current?.syncCourseMarks([], 0);
        sceneRef.current?.syncStopZone({
          x: NOVICE_PARKING_ZONE.x,
          z: NOVICE_PARKING_ZONE.z,
          headingDeg: NOVICE_PARKING_ZONE.headingDeg,
        });
        noviceVoiceRef.current?.speak(NOVICE_PARKING_STAGES.approach.voiceHint, {
          clipKey: 'parking_garage',
        });
      } else if (activity === 'wind_lab') {
        setSimTimeScale(1);
        setShowWindRose(true);
        setShowWindField(true);
        setShowSailVectors(true);
        if (sim) {
          sim.wind = {
            ...sim.wind,
            speedKts: labWindKts,
            fromDeg: labWindFromDeg,
            mode: 'regulier',
            turbulence: 0.06,
          };
          sim.realismLevel = 0.25;
          const traversRad = ((labWindFromDeg + 90) * Math.PI) / 180;
          sim.resetPosition(6, 54, traversRad, true);
          sim.input.sheetTrim = 0.36;
          sim.speedMs = 3.6;
        }
        sceneRef.current?.syncCourseMarks([], 0);
        sceneRef.current?.syncStopZone(null);
        noviceVoiceRef.current?.speak(
          'Bienvenue au Labo des allures. Observe les quatre allures clés : Travers, Près, Largue et Zone d’arrêt, en pilotant ou avec les boutons, pour valider l’atelier.',
          { clipKey: 'wind_lab' },
        );
      } else if (activity === 'final_course') {
        setCameraMode('haute');
        if (sim) {
          sim.wind = {
            ...sim.wind,
            speedKts: NOVICE_WIND_KTS,
            fromDeg: NOVICE_WIND_FROM_DEG,
            mode: 'regulier',
            turbulence: 0.08,
          };
          sim.realismLevel = 0.25;
          sim.resetPosition(
            NOVICE_FINAL_COURSE_START_POSE.x,
            NOVICE_FINAL_COURSE_START_POSE.z,
            NOVICE_FINAL_COURSE_START_POSE.headingRad,
            true,
          );
          sim.input.sheetTrim = 0.44;
          sim.speedMs = 4.2;
          const refGhost = buildReferenceGhostForCourse({
            marks: NOVICE_FINAL_COURSE_MARKS,
            laps: NOVICE_FINAL_COURSE_LAPS,
            spawn: NOVICE_FINAL_COURSE_START_POSE,
            windFromDeg: NOVICE_WIND_FROM_DEG,
            targetSpeedMs: 9.2,
          });
          sim.setActiveGhost(refGhost.samples, refGhost.totalTimeSec);
          sim.customGhostTimeSec = 0;
          sim.race.ghostEnabled = finalCourseGhostEnabledRef.current;
        }
        const nowMs = performance.now();
        noviceFinalCourseRef.current = {
          stage: 'running',
          lap: 1,
          targetMarkIdx: 1,
          startMs: nowMs,
          elapsedSec: 0,
          lastHudSyncMs: nowMs,
        };
        const firstMark = NOVICE_FINAL_COURSE_MARKS[1];
        setNoviceFinalCourseHud({
          stage: 'running',
          lap: 1,
          totalLaps: NOVICE_FINAL_COURSE_LAPS,
          targetMarkIdx: 1,
          targetLabel: firstMark.label,
          legTip: NOVICE_FINAL_COURSE_LEG_TIPS[1],
          distM: Math.round(
            Math.hypot(
              firstMark.x - NOVICE_FINAL_COURSE_START_POSE.x,
              firstMark.z - NOVICE_FINAL_COURSE_START_POSE.z,
            ),
          ),
          elapsedSec: 0,
          turnCue: 'straight',
        });
        sceneRef.current?.syncCourseMarks(NOVICE_FINAL_COURSE_MARKS, 1);
        sceneRef.current?.syncStopZone(null);
        noviceVoiceRef.current?.speak(
          'Test final ! Enchaîne deux tours complets autour des trois bouées. Cap sur la bouée 1 côté mer en bordant ton écoute.',
          { clipKey: 'final_course' },
        );
      } else if (activity === 'clean_start') {
        if (sim) {
          sim.customGhostTimeSec = null;
          sim.setActiveGhost([], null);
          sim.resetPosition(6, 68, -Math.PI * 0.5, false); // Stopped head-to-wind (West)
          sim.speedMs = 0;
          sim.input.sheetTrim = 0.08;
        }
        noviceCleanStartStageRef.current = 'release_and_bear_away';
        noviceCleanStartStallWarnRef.current = false;
        setNoviceCleanStartStage('release_and_bear_away');
        setNoviceCleanStartStallWarn(false);
        sceneRef.current?.syncCourseMarks([], 0);
        sceneRef.current?.syncStopZone(null);
        noviceVoiceRef.current?.speak(NOVICE_CLEAN_START_STAGES.release_and_bear_away.voiceHint, {
          clipKey: 'clean_start',
        });
      } else if (activity === 'upwind_tack') {
        if (sim) {
          sim.resetPosition(
            NOVICE_UPWIND_START_POSE.x,
            NOVICE_UPWIND_START_POSE.z,
            NOVICE_UPWIND_START_POSE.headingRad,
            true,
          );
          sim.input.sheetTrim = 0.72;
          sim.speedMs = 4.8;
        }
        noviceUpwindRef.current = {
          stage: 'first_board',
          tackSign: 1,
          tackCount: 0,
          lastHudSyncMs: 0,
        };
        setNoviceUpwindTackStage('first_board');
        setNoviceUpwindTackCount(0);
        setNoviceUpwindDistM(
          Math.round(
            Math.hypot(
              NOVICE_UPWIND_MARK.x - NOVICE_UPWIND_START_POSE.x,
              NOVICE_UPWIND_MARK.z - NOVICE_UPWIND_START_POSE.z,
            ),
          ),
        );
        sceneRef.current?.syncCourseMarks([NOVICE_UPWIND_MARK], 0);
        sceneRef.current?.syncStopZone(null);
        noviceVoiceRef.current?.speak(NOVICE_UPWIND_TACK_STAGES.first_board.voiceHint, {
          clipKey: 'upwind_tack',
        });
      } else if (activity === 'smooth_gybe') {
        setCameraMode('haute');
        if (sim) {
          sim.wind = {
            ...sim.wind,
            speedKts: 15,
            fromDeg: NOVICE_WIND_FROM_DEG,
            mode: 'regulier',
            turbulence: 0.05,
          };
          sim.resetPosition(
            NOVICE_SMOOTH_GYBE_START.x,
            NOVICE_SMOOTH_GYBE_START.z,
            NOVICE_SMOOTH_GYBE_START.headingRad,
            true,
          );
          sim.input.sheetTrim = 0.5;
          sim.speedMs = 5.2;
        }
        noviceSmoothGybeRef.current = {
          stage: 'approach_broad',
          completedCount: 0,
          passedDownwind: false,
          easedSheet: false,
          wrongWayWarnMs: 0,
          lastHudSyncMs: 0,
        };
        setNoviceSmoothGybeStage('approach_broad');
        setNoviceSmoothGybeHud({
          completedCount: 0,
          totalCount: NOVICE_SMOOTH_GYBE_TOTAL,
          turnSide: 'right',
          distToBuoyM: 74,
          sheetOk: true,
          wrongWayTack: false,
          buoyLabel: NOVICE_SMOOTH_GYBE_MARKS[0].label,
        });
        sceneRef.current?.syncCourseMarks(NOVICE_SMOOTH_GYBE_MARKS, 0);
        sceneRef.current?.syncStopZone(null);
        noviceVoiceRef.current?.speak(NOVICE_SMOOTH_GYBE_STAGES.approach_broad.voiceHint, {
          clipKey: 'smooth_gybe',
        });
      } else if (activity === 'apparent_wind') {
        setCameraMode('char');
        setShowSailVectors(true);
        setShowWindRose(true);
        if (sim) {
          sim.wind = {
            ...sim.wind,
            speedKts: 16,
            fromDeg: NOVICE_WIND_FROM_DEG,
            mode: 'regulier',
            turbulence: 0.05,
          };
          sim.resetPosition(6, 95, 0, true);
          sim.input.sheetTrim = 0.28;
          sim.speedMs = 3.2;
        }
        noviceApparentWindRef.current = {
          stage: 'trim_green',
          holdSec: 0,
          lastHudSyncMs: 0,
        };
        setNoviceApparentWindStage('trim_green');
        setNoviceApparentWindHoldSec(0);
        sceneRef.current?.syncCourseMarks([], 0);
        sceneRef.current?.syncStopZone(null);
        noviceVoiceRef.current?.speak(NOVICE_APPARENT_WIND_STAGES.trim_green.voiceHint, {
          clipKey: 'apparent_wind',
        });
      } else if (activity === 'right_of_way') {
        setCameraMode('haute');
        if (sim) {
          sim.resetPosition(
            NOVICE_RIGHT_OF_WAY_START.x,
            NOVICE_RIGHT_OF_WAY_START.z,
            NOVICE_RIGHT_OF_WAY_START.headingRad,
            true,
          );
          sim.input.sheetTrim = 0.52;
          sim.speedMs = 4.6;
        }
        noviceRightOfWayRef.current = {
          stage: 'navigate_traffic',
          aiRedX: 8,
          aiRedZ: -18,
          aiYellowX: 6,
          aiYellowZ: 22,
          lastHudSyncMs: 0,
        };
        setNoviceRightOfWayStage('navigate_traffic');
        setNoviceRightOfWayDistM(
          Math.round(
            Math.hypot(
              NOVICE_RIGHT_OF_WAY_GOAL.x - NOVICE_RIGHT_OF_WAY_START.x,
              NOVICE_RIGHT_OF_WAY_GOAL.z - NOVICE_RIGHT_OF_WAY_START.z,
            ),
          ),
        );
        sceneRef.current?.syncCourseMarks([NOVICE_RIGHT_OF_WAY_GOAL], 0);
        sceneRef.current?.syncStopZone(null);
        noviceVoiceRef.current?.speak(NOVICE_RIGHT_OF_WAY_STAGES.navigate_traffic.voiceHint, {
          clipKey: 'right_of_way',
        });
      } else if (activity === 'beach_hazards') {
        setCameraMode('haute');
        if (sim) {
          sim.resetPosition(
            NOVICE_BEACH_HAZARDS_START.x,
            NOVICE_BEACH_HAZARDS_START.z,
            NOVICE_BEACH_HAZARDS_START.headingRad,
            true,
          );
          sim.input.sheetTrim = 0.52;
          sim.speedMs = 4.6;
        }
        noviceBeachHazardsRef.current = {
          stage: 'slalom_clean',
          inSoftSand: false,
          lastHudSyncMs: 0,
        };
        setNoviceBeachHazardsStage('slalom_clean');
        setNoviceBeachHazardsInSoftSand(false);
        setNoviceBeachHazardsDistM(
          Math.round(
            Math.hypot(
              NOVICE_BEACH_HAZARDS_GOAL.x - NOVICE_BEACH_HAZARDS_START.x,
              NOVICE_BEACH_HAZARDS_GOAL.z - NOVICE_BEACH_HAZARDS_START.z,
            ),
          ),
        );
        sceneRef.current?.syncCourseMarks([NOVICE_BEACH_HAZARDS_GOAL], 0);
        sceneRef.current?.syncStopZone(null);
        sceneRef.current?.syncHazardZones(NOVICE_BEACH_HAZARD_ZONES);
        noviceVoiceRef.current?.speak(NOVICE_BEACH_HAZARDS_STAGES.slalom_clean.voiceHint, {
          clipKey: 'beach_hazards',
        });
      }
    },
    [
      ensureAudioReadyOnGesture,
      labWindFromDeg,
      labWindKts,
      markSchoolModuleDone,
      prepareNoviceBeachScene,
    ],
  );

  const handleChangeLabWindKts = useCallback((kts: number) => {
    const clamped = Math.max(6, Math.min(28, Math.round(kts)));
    setLabWindKts(clamped);
    if (simRef.current) {
      simRef.current.wind = { ...simRef.current.wind, speedKts: clamped };
    }
  }, []);

  const handleChangeLabWindFromDeg = useCallback((deg: number) => {
    const norm = ((Math.round(deg) % 360) + 360) % 360;
    setLabWindFromDeg(norm);
    if (simRef.current) {
      simRef.current.wind = { ...simRef.current.wind, fromDeg: norm };
    }
  }, []);

  const handleUpdateStudentName = useCallback((name: string) => {
    const cleaned = name.slice(0, 28);
    setSchoolProgress((prev) => {
      const next = { ...prev, studentName: cleaned };
      saveSchoolProgress(next);
      return next;
    });
  }, []);

  const handleUpdateClubName = useCallback((clubName: string) => {
    const cleaned = clubName.slice(0, 52) || DEFAULT_SCHOOL_CLUB_NAME;
    setSchoolProgress((prev) => {
      const next = { ...prev, clubName: cleaned };
      saveSchoolProgress(next);
      return next;
    });
  }, []);

  const handleRecordQuizScore = useCallback((score: number) => {
    setSchoolProgress((prev) => {
      const best = prev.bestQuizScore === null ? score : Math.max(prev.bestQuizScore, score);
      const next: SchoolProgressState = {
        ...prev,
        bestQuizScore: best,
        quizCompletedAt: new Date().toISOString(),
      };
      saveSchoolProgress(next);
      return next;
    });
  }, []);

  const handleJoinStageAsStudent = useCallback(
    (params: { code: string; name: string }) => {
      const cleanedName = params.name.trim().slice(0, 28) || 'Élève';
      handleUpdateStudentName(cleanedName);
      setActiveCloudHostCode(null);
      setActiveCloudStudentStage(null);
      let currentActivity: StageStudentActivity = 'intro';
      if (novicePhaseRef.current === 'demo') currentActivity = 'demo';
      else if (novicePhaseRef.current === 'practice') currentActivity = noviceActivityRef.current;
      stageClientRef.current?.joinAsStudent({
        code: params.code,
        name: cleanedName,
        currentActivity,
        completedModules: schoolProgress.completedModules,
        bestQuizScore: schoolProgress.bestQuizScore,
        bestFinalCourseSec: schoolProgress.bestFinalCourseSec,
      });
    },
    [
      handleUpdateStudentName,
      schoolProgress.bestFinalCourseSec,
      schoolProgress.bestQuizScore,
      schoolProgress.completedModules,
    ],
  );

  const handleCreateCloudStage = useCallback(
    async (params: {
      clubName: string;
      groupName: string;
      instructorName: string;
      scheduledDate: string;
      selectedModules: SchoolModuleId[];
      includeQuiz: boolean;
      instructorNote: string;
      allowGuestTracking: boolean;
    }) => {
      setCloudStageError(null);
      try {
        const created = await createInstructorCloudStage(params);
        stageClientRef.current?.disconnect();
        setActiveCloudStudentStage(null);
        setActiveCloudHostCode(created.code);
        void refreshCloudStages();
      } catch (err) {
        setCloudStageError(
          err instanceof Error
            ? err.message
            : 'Impossible de créer la séance permanente. Vérifie ton accès moniteur.',
        );
      }
    },
    [refreshCloudStages],
  );

  const handleUpdateCloudStageProgram = useCallback(
    async (
      code: string,
      patch: {
        groupName?: string;
        scheduledDate?: string;
        selectedModules?: SchoolModuleId[];
        includeQuiz?: boolean;
        instructorNote?: string;
        isOpen?: boolean;
        allowGuestTracking?: boolean;
      },
    ) => {
      setCloudStageError(null);
      try {
        await updateCloudStageFields(code, patch);
        void refreshCloudStages();
      } catch (err) {
        setCloudStageError(
          err instanceof Error
            ? err.message
            : 'Impossible de mettre à jour le programme de la séance.',
        );
      }
    },
    [refreshCloudStages],
  );

  const handleAddInstructor = useCallback(
    async (params: { email: string; displayName: string }) => {
      setCloudStageError(null);
      try {
        await addClubInstructor(params);
        await refreshInstructorsList();
      } catch (err) {
        setCloudStageError(
          err instanceof Error ? err.message : 'Impossible d’ajouter ce moniteur.',
        );
      }
    },
    [refreshInstructorsList],
  );

  const handleRemoveInstructor = useCallback(
    async (email: string) => {
      setCloudStageError(null);
      try {
        await removeClubInstructor(email);
        await refreshInstructorsList();
      } catch (err) {
        setCloudStageError(
          err instanceof Error ? err.message : 'Impossible de retirer ce moniteur.',
        );
      }
    },
    [refreshInstructorsList],
  );

  const handleJoinCloudStageAsStudent = useCallback(
    async (params: { stage: CloudStageSummary; name: string }) => {
      const cleanedName = params.name.trim().slice(0, 28) || 'Élève';
      handleUpdateStudentName(cleanedName);
      setCloudStageError(null);
      try {
        let currentActivity: StageStudentActivity = 'intro';
        if (novicePhaseRef.current === 'demo') currentActivity = 'demo';
        else if (novicePhaseRef.current === 'practice') currentActivity = noviceActivityRef.current;

        const merged = await upsertStudentCloudSubmission({
          stage: params.stage,
          studentName: cleanedName,
          currentActivity,
          completedModules: schoolProgress.completedModules,
          bestQuizScore: schoolProgress.bestQuizScore,
          bestFinalCourseSec: schoolProgress.bestFinalCourseSec,
        });
        mergeRemoteSubmissionLocally(merged);
        stageClientRef.current?.disconnect();
        setActiveCloudHostCode(null);
        setActiveCloudStudentStage(params.stage);
        try {
          window.localStorage.setItem('cvbm_cloud_stage_student_code_v1', params.stage.code);
        } catch {
          // ignore
        }
      } catch (err) {
        setCloudStageError(
          err instanceof Error
            ? err.message
            : 'Impossible d’enregistrer ta progression. Vérifie ta connexion Google.',
        );
      }
    },
    [
      handleUpdateStudentName,
      mergeRemoteSubmissionLocally,
      schoolProgress.bestFinalCourseSec,
      schoolProgress.bestQuizScore,
      schoolProgress.completedModules,
    ],
  );

  const handleJoinCloudStageAsGuest = useCallback(
    (params: { stage: CloudStageSummary; name: string }) => {
      const cleanedName = params.name.trim().slice(0, 28) || 'Élève';
      handleUpdateStudentName(cleanedName);
      setCloudStageError(null);
      stageClientRef.current?.disconnect();
      setActiveCloudHostCode(null);
      setActiveCloudStudentStage(params.stage);
      try {
        window.localStorage.setItem('cvbm_cloud_stage_student_code_v1', params.stage.code);
      } catch {
        // ignore
      }
      if (params.stage.allowGuestTracking) {
        let currentActivity: StageStudentActivity = 'intro';
        if (novicePhaseRef.current === 'demo') currentActivity = 'demo';
        else if (novicePhaseRef.current === 'practice') currentActivity = noviceActivityRef.current;

        void upsertStudentCloudSubmission({
          stage: params.stage,
          studentName: cleanedName,
          currentActivity,
          completedModules: schoolProgress.completedModules,
          bestQuizScore: schoolProgress.bestQuizScore,
          bestFinalCourseSec: schoolProgress.bestFinalCourseSec,
        })
          .then((merged) => mergeRemoteSubmissionLocally(merged))
          .catch(() => {
            // Non-blocking fallback; background effect retries
          });
      }
    },
    [
      handleUpdateStudentName,
      mergeRemoteSubmissionLocally,
      schoolProgress.bestFinalCourseSec,
      schoolProgress.bestQuizScore,
      schoolProgress.completedModules,
    ],
  );

  const effectiveStageState: StageClientState = activeCloudHostCode && cloudHostSnapshot
    ? {
        role: 'host',
        connected: true,
        session: cloudHostSnapshot,
        studentId: clubUser?.uid ?? '',
        error: cloudStageError,
      }
    : activeCloudStudentStage
      ? {
          role: 'student',
          connected: true,
          session: {
            code: activeCloudStudentStage.code,
            clubName: activeCloudStudentStage.clubName,
            groupName: activeCloudStudentStage.groupName,
            instructorName: activeCloudStudentStage.instructorName,
            scheduledDate: activeCloudStudentStage.scheduledDate,
            selectedModules: activeCloudStudentStage.selectedModules,
            includeQuiz: activeCloudStudentStage.includeQuiz,
            instructorNote: activeCloudStudentStage.instructorNote,
            isOpen: activeCloudStudentStage.isOpen,
            allowGuestTracking: activeCloudStudentStage.allowGuestTracking,
            activeDirective: activeCloudStudentStage.activeDirective,
            directiveSeq: cloudStudentDirectiveSeq,
            createdAtMs: activeCloudStudentStage.createdAtMs,
            students: [],
            source: 'cloud',
          },
          studentId: clubUser?.uid ?? '',
          error: cloudStageError,
        }
      : {
          ...stageState,
          error: cloudStageError || stageState.error,
        };

  const handleLaunchSchoolModuleFromStage = useCallback(
    (modId: SchoolModuleId) => {
      setUiMode('novice');
      setShowWelcome(false);
      if (modId === 'demo') {
        handleStartNoviceDemo();
      } else {
        handleStartNovicePractice(modId);
      }
    },
    [handleStartNoviceDemo, handleStartNovicePractice],
  );

  const handleToggleNoviceDemoPause = useCallback(() => {
    setNoviceDemoPaused((prev) => {
      const next = !prev;
      noviceDemoPausedRef.current = next;
      if (next) {
        noviceVoiceRef.current?.stop();
      } else {
        noviceDemoStepStartMsRef.current = performance.now();
        noviceDemoVoiceDoneRef.current = false;
        const spec = NOVICE_DEMO_STEPS[noviceDemoStepRef.current];
        if (spec) {
          noviceVoiceRef.current?.speak(spec.voiceText, {
            clipKey: `demo_${noviceDemoStepRef.current}`,
            fallbackMs: spec.minDurationSec * 1000,
            onEnd: () => {
              noviceDemoVoiceDoneRef.current = true;
            },
          });
        }
      }
      return next;
    });
  }, []);

  const handleToggleNoviceVoiceMuted = useCallback(() => {
    setNoviceVoiceMuted((prev) => {
      const next = !prev;
      noviceVoiceRef.current?.setMuted(next);
      return next;
    });
  }, []);

  const startNovicePracticeRef = useRef(handleStartNovicePractice);
  useEffect(() => {
    startNovicePracticeRef.current = handleStartNovicePractice;
  }, [handleStartNovicePractice]);

  const handleSwitchUiModeClean = useCallback(
    (target: AppUiMode) => {
      if (target === 'novice') {
        handleEnterNoviceMode();
        return;
      }
      noviceVoiceRef.current?.stop();
      directSteerRef.current = null;
      directSheetRef.current = null;
      setUiMode(target);
      setStartCamera(target === 'mobile' ? 'haute' : 'pilote');
      if (uiModeRef.current === 'novice') {
        const sim = simRef.current;
        if (sim) {
          sim.manualGustKts = 0;
          sim.brakingToWind = false;
          sim.assistSheet = assistSheet;
          if (rideStyle === 'debutant') {
            sim.realismLevel = 0.22;
            sim.steerFeel = 'doux';
          } else if (rideStyle === 'sport') {
            sim.realismLevel = 0.82;
            sim.steerFeel = 'direct';
          } else {
            sim.realismLevel = 0.45;
            sim.steerFeel = 'fin';
          }
          sim.paused = true;
        }
        sceneRef.current?.syncStopZone(null);
        sceneRef.current?.syncHazardZones([]);
        if (!mpRoomRef.current) {
          sceneRef.current?.syncRemoteRacers([], null);
        }
        syncSpotConditionsToSim(
          activeSpotIdRef.current,
          weatherMap,
          usingTestBreeze,
          autoSandBySpot,
          sandType,
        );
        if (windChoice === 'sport_22' && simRef.current) {
          simRef.current.wind.speedKts = 22;
        }
        const marks = getMarksForCourseMode(courseModeRef.current);
        sceneRef.current?.syncCourseMarks(marks, marks.length > 1 ? 1 : 0);
        setShowWelcome(true);
        setCameraMode('atelier');
      } else if (target === 'mobile' && mobileControlModeRef.current !== 'touch') {
        handleActivateGyro();
      }
    },
    [
      assistSheet,
      autoSandBySpot,
      handleActivateGyro,
      handleEnterNoviceMode,
      rideStyle,
      sandType,
      syncSpotConditionsToSim,
      usingTestBreeze,
      weatherMap,
      windChoice,
    ],
  );

  // Sync course buoys to 3D scene whenever courseMode changes (skip if currently inside Novice loop)
  useEffect(() => {
    freeMarkRoundingRef.current.reset();
    if (uiMode === 'novice') return;
    const marks = getMarksForCourseMode(courseMode);
    const startIdx = marks.length > 1 ? 1 : 0;
    setActiveMarkIdx(startIdx);
    activeMarkIdxRef.current = startIdx;
    sceneRef.current?.syncCourseMarks(marks, startIdx);
  }, [courseMode, uiMode]);

  // Keyboard shortcuts + global input safety release (blur / tab switch never leaves steer or sheet stuck)
  useEffect(() => {
    const clearAllStuckControls = () => {
      keysRef.current.clear();
      directSteerRef.current = null;
      dragSteerRef.current = null;
      directSheetRef.current = null;
      buttonSteerRef.current = 0;
      keySteerRef.current = 0;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (modalOpenRef.current) return;
      const inNovice = uiModeRef.current === 'novice';
      const inNovicePractice = inNovice && novicePhaseRef.current === 'practice';
      if (showWelcomeRef.current && !inNovicePractice) return;
      if (!inNovice && activePanelRef.current !== 'play') return;

      if (
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'Space'
      ) {
        e.preventDefault();
      }

      // Keyboard steering or sheeting always supersedes any dangling touch/drag override
      if (
        e.code === 'KeyQ' ||
        e.code === 'KeyA' ||
        e.code === 'ArrowLeft' ||
        e.code === 'KeyD' ||
        e.code === 'ArrowRight'
      ) {
        directSteerRef.current = null;
        dragSteerRef.current = null;
      }
      if (
        e.code === 'KeyZ' ||
        e.code === 'KeyW' ||
        e.code === 'ArrowUp' ||
        e.code === 'KeyS' ||
        e.code === 'ArrowDown' ||
        e.code === 'KeyX'
      ) {
        directSheetRef.current = null;
      }

      keysRef.current.add(e.code);

      const sim = simRef.current;
      if (!sim) return;

      if (e.code === 'KeyX') {
        if (inNovice && !inNovicePractice) return;
        sim.assistSheet = false;
        if (!inNovice) setAssistSheet(false);
        sim.input.sheetTrim = 0;
      } else if (e.code === 'KeyR') {
        clearAllStuckControls();
        if (inNovice) {
          if (inNovicePractice) {
            if (sim.capsized || sim.getTelemetry().surface === 'mer') {
              sim.rightYacht();
            } else {
              startNovicePracticeRef.current(noviceActivityRef.current);
            }
          }
          return;
        }
        if (sim.capsized || sim.getTelemetry().surface === 'mer') {
          sim.rightYacht();
        } else {
          sim.resetForCurrentWind(true);
        }
      } else if (e.code === 'Space') {
        // In Découverte drills, never auto-brake to wind so the student always steers upwind manually
        if (inNovice) return;
        sim.brakingToWind = !sim.brakingToWind;
      } else if (e.code === 'KeyV') {
        if (inNovice && !inNovicePractice) return;
        setCameraMode((prev) => {
          const idx = CAMERA_CYCLE.indexOf(prev);
          return CAMERA_CYCLE[(idx + 1) % CAMERA_CYCLE.length];
        });
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    const onVisibilityChange = () => {
      if (document.hidden) clearAllStuckControls();
    };

    const onWheel = (e: WheelEvent) => {
      if (modalOpenRef.current) return;
      const zoomed = sceneRef.current?.adjustCameraZoom(e.deltaY);
      const inNovice = uiModeRef.current === 'novice';
      const inNovicePractice = inNovice && novicePhaseRef.current === 'practice';
      if (
        !zoomed &&
        simRef.current &&
        (!showWelcomeRef.current || inNovicePractice) &&
        (activePanelRef.current === 'play' || inNovicePractice)
      ) {
        if (inNovice && !inNovicePractice) return;
        directSheetRef.current = null;
        // Tactile scroll-wheel sheet control in driving views: scroll down = border, scroll up = choquer
        if (simRef.current.assistSheet) {
          simRef.current.assistSheet = false;
          if (!inNovice) setAssistSheet(false);
        }
        simRef.current.brakingToWind = false;
        const delta = Math.sign(e.deltaY) * 0.045;
        simRef.current.input.sheetTrim = Math.max(
          0,
          Math.min(1, simRef.current.input.sheetTrim + delta),
        );
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('blur', clearAllStuckControls);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('blur', clearAllStuckControls);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  const handleRightYachtInPlace = useCallback(() => {
    keysRef.current.clear();
    directSteerRef.current = null;
    dragSteerRef.current = null;
    directSheetRef.current = null;
    buttonSteerRef.current = 0;
    keySteerRef.current = 0;
    const sim = simRef.current;
    if (sim) {
      sim.rightYacht();
    }
    // If the student capsized or got a recoverable fault in an École atelier, let them continue cleanly right here
    if (noviceGustStageRef.current === 'capsized') {
      noviceGustStageRef.current = 'build_speed';
      setNoviceGustStage('build_speed');
    }
    if (noviceTwoWheelsStageRef.current === 'capsized') {
      noviceTwoWheelsStageRef.current = 'build_lift';
      setNoviceTwoWheelsStage('build_lift');
    }
    if (noviceSmoothGybeRef.current.stage === 'capsized') {
      noviceSmoothGybeRef.current.stage = 'approach_broad';
      setNoviceSmoothGybeStage('approach_broad');
    }
    if (noviceBeachHazardsRef.current.stage === 'zone_fault') {
      noviceBeachHazardsRef.current.stage = 'slalom_clean';
      setNoviceBeachHazardsStage('slalom_clean');
    }
  }, []);

  const handleStartChrono = useCallback(
    (targetMode?: QuickCourseMode, lapsCount?: number, dailyMode = false) => {
      const sim = simRef.current;
      if (!sim) return;
      const resolvedMode =
        targetMode ?? (courseModeRef.current === 'free' ? 'banane' : courseModeRef.current);
      if (resolvedMode === 'free') return;
      const laps = lapsCount ?? chronoLaps;

      // Stop any running Speed Run 30s
      speedRunActiveRef.current = false;
      setSpeedRunLive({ active: false, remainingSec: 30, peakSpeedKmh: 0 });
      setSpeedRunFinish(null);
      setShareFeedback(null);
      setClubPublishStatus(null);
      setIsDailyChallengeRun(dailyMode);
      isDailyChallengeRunRef.current = dailyMode;
      currentRunSplitsRef.current = [];

      const applyGhostSelection = (
        courseId: string,
        totalLaps: number,
        mode: GhostMode,
      ) => {
        const recKey = `${courseId}_${totalLaps}`;
        const saved = chronoRecordsRef.current[recKey];
        sim.customGhostTimeSec = null;
        if (mode === 'off') {
          sim.race.ghostEnabled = false;
          sim.setActiveGhost([], saved ? saved.timeSec : null);
          return;
        }
        if (mode === 'personal' && saved && saved.ghost.length >= 2) {
          sim.race.ghostEnabled = true;
          sim.setActiveGhost(saved.ghost, saved.timeSec);
          return;
        }
        const marksForRef = sim.getActiveCourseMarks();
        const preset = COURSE_PRESETS.find((c) => c.id === courseId);
        const refGhost = buildReferenceGhostForCourse({
          marks: marksForRef,
          laps: totalLaps,
          spawn: preset?.spawn ?? { x: sim.x, z: sim.z, headingRad: sim.headingRad },
          windFromDeg: sim.wind.fromDeg,
          targetSpeedMs: 11.2,
        });
        sim.race.ghostEnabled = refGhost.samples.length >= 2;
        sim.setActiveGhost(refGhost.samples, saved ? saved.timeSec : refGhost.totalTimeSec);
      };

      peakRaceSpeedRef.current = 0;
      setPeakRaceSpeedKmh(0);
      setIsNewBestChrono(false);
      setFreeLapFinish(null);
      sim.paused = false;
      sim.startRace(resolvedMode, false, 'quick', laps);
      applyGhostSelection(resolvedMode, laps, ghostModeRef.current);

      const marks = sim.getActiveCourseMarks();
      activeMarkIdxRef.current = sim.race.nextMarkIndex;
      setActiveMarkIdx(sim.race.nextMarkIndex);
      sceneRef.current?.syncCourseMarks(marks, sim.race.nextMarkIndex);
    },
    [chronoLaps],
  );

  const handleCycleGhostMode = useCallback(() => {
    const sim = simRef.current;
    const courseId = courseModeRef.current;
    const recKey = `${courseId}_${chronoLaps}`;
    const saved = chronoRecordsRef.current[recKey];
    const hasPersonal = Boolean(saved && saved.ghost.length >= 2);
    setGhostMode((prev) => {
      const next: GhostMode =
        prev === 'personal'
          ? 'reference'
          : prev === 'reference'
            ? 'off'
            : hasPersonal
              ? 'personal'
              : 'reference';
      ghostModeRef.current = next;
      if (sim && courseId !== 'free') {
        sim.customGhostTimeSec = null;
        if (next === 'off') {
          sim.race.ghostEnabled = false;
          sim.setActiveGhost([], saved ? saved.timeSec : null);
        } else if (next === 'personal' && hasPersonal && saved) {
          sim.race.ghostEnabled = true;
          sim.setActiveGhost(saved.ghost, saved.timeSec);
        } else {
          const marksForRef = sim.getActiveCourseMarks();
          const preset = COURSE_PRESETS.find((c) => c.id === courseId);
          const refGhost = buildReferenceGhostForCourse({
            marks: marksForRef,
            laps: chronoLaps,
            spawn: preset?.spawn ?? { x: sim.x, z: sim.z, headingRad: sim.headingRad },
            windFromDeg: sim.wind.fromDeg,
            targetSpeedMs: 11.2,
          });
          sim.race.ghostEnabled = refGhost.samples.length >= 2;
          sim.setActiveGhost(refGhost.samples, saved ? saved.timeSec : refGhost.totalTimeSec);
        }
      }
      return next;
    });
  }, [chronoLaps]);

  const handleStopChrono = useCallback(() => {
    if (simRef.current) {
      simRef.current.customGhostTimeSec = null;
      simRef.current.stopRace();
    }
    setIsNewBestChrono(false);
    setFreeLapFinish(null);
    setIsDailyChallengeRun(false);
    isDailyChallengeRunRef.current = false;
    setShareFeedback(null);
    setClubPublishStatus(null);
  }, []);

  const handleStopSpeedRun = useCallback(() => {
    speedRunActiveRef.current = false;
    setSpeedRunLive({ active: false, remainingSec: 30, peakSpeedKmh: 0 });
    setSpeedRunFinish(null);
    setShareFeedback(null);
    setClubPublishStatus(null);
  }, []);

  const handleSelectCourseMode = useCallback((mode: QuickCourseMode) => {
    setCourseMode(mode);
    setIsDailyChallengeRun(false);
    isDailyChallengeRunRef.current = false;
    setFreeLapFinish(null);
    setSpeedRunFinish(null);
    speedRunActiveRef.current = false;
    setSpeedRunLive({ active: false, remainingSec: 30, peakSpeedKmh: 0 });
    freeLapStartMsRef.current = performance.now();
    freeLapPeakKmhRef.current = 0;
    freeLapCountRef.current = 0;
    if (simRef.current && simRef.current.race.phase !== 'idle') {
      simRef.current.stopRace();
    }
  }, []);

  const activateDrivingSession = useCallback(() => {
    // CRITICAL FOR iOS SAFARI: Request gyroscope permission FIRST in the click gesture,
    // then arm Audio & Screen Wake Lock so iOS never drops the sensor prompt.
    if (uiModeRef.current === 'mobile' && mobileControlModeRef.current !== 'touch') {
      handleActivateGyro();
    } else {
      wakeLockRef.current?.setWanted(true, 150);
    }
    ensureAudioReadyOnGesture();
    setShowWelcome(false);
    setLeaderboardOpen(false);
    setActivePanel('play');
    setCameraMode(startCamera);
  }, [ensureAudioReadyOnGesture, handleActivateGyro, startCamera]);

  const handleStartSailing = useCallback(() => {
    const sim = simRef.current;
    setFreeLapFinish(null);
    setSpeedRunFinish(null);
    speedRunActiveRef.current = false;
    setSpeedRunLive({ active: false, remainingSec: 30, peakSpeedKmh: 0 });
    freeLapStartMsRef.current = performance.now();
    freeLapPeakKmhRef.current = 0;
    freeLapCountRef.current = 0;
    if (sim) {
      sim.paused = false;
      sim.assistSheet = assistSheet;
      if (courseModeRef.current !== 'free' && chronoEnabled) {
        handleStartChrono(courseModeRef.current, chronoLaps, false);
      } else {
        sim.stopRace();
        freeMarkRoundingRef.current.reset();
        const preset = COURSE_PRESETS.find((c) => c.id === courseModeRef.current);
        if (preset) {
          sim.resetPosition(preset.spawn.x, preset.spawn.z, preset.spawn.headingRad, true);
          activeMarkIdxRef.current = 1;
          setActiveMarkIdx(1);
          sceneRef.current?.syncCourseMarks(preset.marks, 1);
        } else {
          sim.resetForCurrentWind(true);
          sceneRef.current?.syncCourseMarks([], 0);
        }
      }
    }
    activateDrivingSession();
  }, [activateDrivingSession, assistSheet, chronoEnabled, chronoLaps, handleStartChrono]);

  const handleStartDailyChallenge = useCallback(() => {
    const sim = simRef.current;
    setCourseMode(dailyChallenge.courseId);
    courseModeRef.current = dailyChallenge.courseId;
    setChronoLaps(dailyChallenge.laps);
    setChronoEnabled(true);
    if (sim) {
      sim.paused = false;
      sim.assistSheet = assistSheet;
    }
    handleStartChrono(dailyChallenge.courseId, dailyChallenge.laps, true);
    activateDrivingSession();
  }, [activateDrivingSession, assistSheet, dailyChallenge, handleStartChrono]);

  const handleStartSpeedRun30 = useCallback(() => {
    const sim = simRef.current;
    setCourseMode('free');
    courseModeRef.current = 'free';
    setIsDailyChallengeRun(false);
    isDailyChallengeRunRef.current = false;
    setFreeLapFinish(null);
    setSpeedRunFinish(null);
    setShareFeedback(null);
    setClubPublishStatus(null);
    if (sim) {
      sim.stopRace();
      sim.paused = false;
      sim.assistSheet = assistSheet;
      sim.resetForCurrentWind(true);
    }
    sceneRef.current?.syncCourseMarks([], 0);
    speedRunPeakRef.current = 0;
    speedRunLastBeepSecRef.current = 0;
    speedRunEndMsRef.current = performance.now() + 30_000;
    speedRunActiveRef.current = true;
    setSpeedRunLive({ active: true, remainingSec: 30, peakSpeedKmh: 0 });
    activateDrivingSession();
    audioRef.current?.playCountdownBeep(true);
    vibrateGo();
    triggerMilestoneFlash('VITESSE 30s !', 'Cherche les risées et pousse à fond !', 'emerald', 1500);
  }, [activateDrivingSession, assistSheet, triggerMilestoneFlash]);

  const handleLaunchCourseFromLeaderboard = useCallback(
    (targetCourse: Exclude<QuickCourseMode, 'free'>, laps: number) => {
      const sim = simRef.current;
      setCourseMode(targetCourse);
      courseModeRef.current = targetCourse;
      setChronoLaps(laps);
      setChronoEnabled(true);
      if (sim) {
        sim.paused = false;
        sim.assistSheet = assistSheet;
      }
      handleStartChrono(targetCourse, laps, false);
      activateDrivingSession();
    },
    [activateDrivingSession, assistSheet, handleStartChrono],
  );

  const handleAcceptIncomingChallenge = useCallback(() => {
    const ch = incomingChallenge;
    if (!ch) return;
    const sim = simRef.current;
    if (sim && ch.windKts) {
      sim.wind.speedKts = ch.windKts;
    }
    setIncomingChallenge(null);
    if (ch.kind === 'speed30') {
      handleStartSpeedRun30();
      return;
    }
    const targetCourse = ch.courseId === 'free' ? 'test_3' : ch.courseId;
    setCourseMode(targetCourse);
    courseModeRef.current = targetCourse;
    setChronoLaps(ch.laps);
    setChronoEnabled(true);
    if (sim) {
      sim.paused = false;
      sim.assistSheet = assistSheet;
    }
    handleStartChrono(targetCourse, ch.laps, false);
    activateDrivingSession();
  }, [
    activateDrivingSession,
    assistSheet,
    handleStartChrono,
    handleStartSpeedRun30,
    incomingChallenge,
  ]);

  const handleShareResult = useCallback(
    async (kind: 'chrono' | 'speed30') => {
      const activeSpotName = SPOT_BY_ID[activeSpotIdRef.current]?.name ?? 'Lestrevet';
      const cust = customizationRef.current;
      const windNow = simRef.current?.wind.speedKts ?? 14;

      if (kind === 'speed30' && speedRunFinish) {
        const medal = computeSpeed30Medal(speedRunFinish.peakSpeedKmh);
        const res = await shareResultCard({
          kind: 'speed30',
          title: 'Chasse à la Vitesse 30s',
          subtitle: 'Record de pointe sur la plage',
          pilotName: pilotNameRef.current,
          sailNumber: cust.sailNumber,
          hullColor: cust.hullColor,
          spotName: activeSpotName,
          windKts: speedRunFinish.windKts,
          heroValue: `${speedRunFinish.peakSpeedKmh.toFixed(1)} km/h`,
          heroLabel: 'Vitesse de pointe',
          secondaryValue: `${speedRunFinish.bestSpeedKmh.toFixed(1)} km/h`,
          secondaryLabel: 'Record perso',
          medal,
          courseId: 'free',
          laps: 1,
          peakSpeedKmh: speedRunFinish.peakSpeedKmh,
        });
        if (res.message) setShareFeedback(res.message);
        return;
      }

      if (telemetry && telemetry.race.phase === 'finished') {
        const elapsed = telemetry.race.elapsedSec;
        const laps = telemetry.race.totalLaps;
        const cMode = courseModeRef.current;
        const medal = computeChronoMedal(cMode, laps, elapsed);
        const res = await shareResultCard({
          kind: isDailyChallengeRunRef.current ? 'daily' : 'chrono',
          title: isDailyChallengeRunRef.current
            ? `Défi du Jour · ${getCourseDisplayName(cMode)}`
            : getCourseDisplayName(cMode),
          subtitle: `${laps} ${laps > 1 ? 'tours' : 'tour'} · Chrono officiel`,
          pilotName: pilotNameRef.current,
          sailNumber: cust.sailNumber,
          hullColor: cust.hullColor,
          spotName: activeSpotName,
          windKts: windNow,
          heroValue: formatChrono(elapsed),
          heroLabel: 'Temps final',
          secondaryValue: `${Math.round(peakRaceSpeedRef.current)} km/h`,
          secondaryLabel: 'Pointe',
          medal,
          courseId: cMode,
          laps,
          timeSec: elapsed,
          peakSpeedKmh: peakRaceSpeedRef.current,
        });
        if (res.message) setShareFeedback(res.message);
      }
    },
    [speedRunFinish, telemetry],
  );

  const handleOpenLeaderboard = useCallback((tab: LeaderboardMode = 'daily') => {
    setLeaderboardTab(tab);
    setLeaderboardOpen(true);
  }, []);

  const handleOpenWelcome = useCallback(() => {
    const sim = simRef.current;
    speedRunActiveRef.current = false;
    setSpeedRunLive({ active: false, remainingSec: 30, peakSpeedKmh: 0 });
    setSpeedRunFinish(null);
    setFreeLapFinish(null);
    setMilestoneFlash(null);
    setTwoWheelActiveSec(0);
    twoWheelStartMsRef.current = 0;
    twoWheelStreakRef.current = 0;
    if (sim) {
      sim.stopRace();
      sim.paused = true;
    }
    setActivePanel('play');
    setCameraMode('atelier');
    setShowWelcome(true);
  }, []);

  // Panel transitions (auto-switch to 360° orbit view when entering Mon Char!)
  const handleSelectPanel = useCallback(
    (panel: ActivePanel) => {
      setActivePanel((prev) => {
        if (panel === 'garage' && prev !== 'garage') {
          if (cameraMode !== 'atelier') {
            prevDriveCamRef.current = cameraMode;
          }
          setCameraMode('atelier');
        } else if (prev === 'garage' && panel !== 'garage') {
          setCameraMode(prevDriveCamRef.current);
        }
        return panel;
      });
    },
    [cameraMode],
  );

  const handleSelectSpot = useCallback(
    (spotId: SpotId) => {
      setActiveSpotId(spotId);
      setUsingTestBreeze(false);
      syncSpotConditionsToSim(spotId, weatherMap, false, autoSandBySpot, sandType);
      simRef.current?.resetForCurrentWind(!showWelcomeRef.current);
    },
    [autoSandBySpot, sandType, syncSpotConditionsToSim, weatherMap],
  );

  const handleSelectSand = useCallback((sand: SandType) => {
    setAutoSandBySpot(false);
    setSandType(sand);
    simRef.current?.setSandType(sand);
  }, []);

  const handleToggleAutoSand = useCallback(() => {
    setAutoSandBySpot((prev) => {
      const next = !prev;
      if (next) {
        const suggested =
          weatherMap[activeSpotId]?.suggestedSand ?? SPOT_BY_ID[activeSpotId].defaultSand;
        setSandType(suggested);
        simRef.current?.setSandType(suggested);
      }
      return next;
    });
  }, [activeSpotId, weatherMap]);

  const handleToggleTestBreeze = useCallback(() => {
    setUsingTestBreeze((prev) => {
      const next = !prev;
      syncSpotConditionsToSim(activeSpotId, weatherMap, next, autoSandBySpot, sandType);
      return next;
    });
  }, [activeSpotId, autoSandBySpot, sandType, syncSpotConditionsToSim, weatherMap]);

  const handleSetSpotPanorama = useCallback(
    (spotId: SpotId, dataUrl: string, fileName: string) => {
      const now = new Date();
      const addedAtLabel = `${String(now.getHours()).padStart(2, '0')}h${String(now.getMinutes()).padStart(2, '0')}`;
      setPanoramasBySpot((prev) => ({
        ...prev,
        [spotId]: {
          dataUrl,
          fileName,
          rotationDeg: prev[spotId]?.rotationDeg ?? 0,
          horizonOffsetDeg: prev[spotId]?.horizonOffsetDeg ?? 0,
          hide3dReliefs: prev[spotId]?.hide3dReliefs ?? true,
          addedAtLabel,
        },
      }));
    },
    [],
  );

  const handleUpdateSpotPanorama = useCallback(
    (
      spotId: SpotId,
      patch: Partial<Pick<CustomPanoramaSettings, 'rotationDeg' | 'horizonOffsetDeg' | 'hide3dReliefs'>>,
    ) => {
      setPanoramasBySpot((prev) => {
        const cur = prev[spotId];
        if (!cur) return prev;
        return {
          ...prev,
          [spotId]: { ...cur, ...patch },
        };
      });
    },
    [],
  );

  const handleClearSpotPanorama = useCallback((spotId: SpotId) => {
    setPanoramasBySpot((prev) => {
      const next = { ...prev };
      delete next[spotId];
      return next;
    });
  }, []);

  const handleJumpToWindiestSpot = useCallback(() => {
    let bestSpot = FRENCH_SPOTS[0].id;
    let maxWind = -1;
    for (const s of FRENCH_SPOTS) {
      const kts = weatherMap[s.id]?.windKts ?? 0;
      if (kts > maxWind) {
        maxWind = kts;
        bestSpot = s.id;
      }
    }
    handleSelectSpot(bestSpot);
  }, [handleSelectSpot, weatherMap]);

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      userManuallyMutedRef.current = !next;
      if (next) {
        audioRef.current?.unlock();
      }
      audioRef.current?.setMuted(!next);
      return next;
    });
  }, []);

  const handleResetPosition = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;
    if (sim.capsized) {
      sim.rightYacht();
    } else {
      sim.resetForCurrentWind(true);
    }
  }, []);

  // =========================================================================
  // MULTIPLAYER RACE CLIENT LIFECYCLE & SYNCHRONIZED GRID STARTS
  // =========================================================================
  const buildLocalMultiplayerProfile = useCallback((): MultiplayerProfile => {
    return {
      name: sanitizePilotName(pilotName),
      hullColor: customization.hullColor,
      sailPrimaryColor: customization.sailPrimaryColor,
      sailAccentColor: customization.sailAccentColor,
      sailNumber: customization.sailNumber,
      sailSizeId: customization.sailSizeId,
    };
  }, [customization, pilotName]);

  useEffect(() => {
    try {
      window.localStorage.setItem(PILOT_NAME_STORAGE_KEY, sanitizePilotName(pilotName));
    } catch {
      // ignore
    }
  }, [pilotName]);

  // Cloud Sync "Mon Ludic" — Hydrate saved yacht customization & pilot nickname on Google sign-in
  useEffect(() => {
    if (!clubUser?.emailVerified) {
      cloudProfileHydratedUidRef.current = null;
      return;
    }
    const uid = clubUser.uid;
    if (cloudProfileHydratedUidRef.current === uid) return;
    let cancelled = false;
    void fetchCloudPilotProfile().then((remote) => {
      if (cancelled) return;
      if (remote) {
        setCustomization(remote.customization);
        setPilotName(remote.pilotName);
      }
      cloudProfileHydratedUidRef.current = uid;
    });
    return () => {
      cancelled = true;
    };
  }, [clubUser?.emailVerified, clubUser?.uid]);

  // Cloud Sync "Mon Ludic" — Debounced cloud save when signed-in pilot customizes yacht or nickname
  useEffect(() => {
    if (!clubUser?.emailVerified || cloudProfileHydratedUidRef.current !== clubUser.uid) {
      return;
    }
    const timer = window.setTimeout(() => {
      void saveCloudPilotProfile({ pilotName, customization }).catch(() => {
        // Non-blocking cloud sync
      });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [clubUser?.emailVerified, clubUser?.uid, customization, pilotName]);

  // Keep connected multiplayer profile synced if user edits colors/name
  useEffect(() => {
    if (mpRoomRef.current && mpClientRef.current) {
      mpClientRef.current.updateProfile(buildLocalMultiplayerProfile());
    }
  }, [buildLocalMultiplayerProfile]);

  useEffect(() => {
    const client = new MultiplayerRaceClient({
      onStatusChange: (st) => {
        setMpConnecting(st.connecting);
        setMpTransport(st.transport);
        setMpError(st.error);
      },
      onRemoteDelta: (playerId, state) => {
        sceneRef.current?.applyRemoteRacerDelta(playerId, state);
      },
      onChatMessage: (message) => {
        setMpLatestChat(message);
      },
      onSnapshot: (snapshot, localId) => {
        mpRoomRef.current = snapshot;
        mpLocalIdRef.current = localId;
        setMpRoom(snapshot ? { ...snapshot, players: snapshot.players.map((p) => ({ ...p })) } : null);
        setMpLocalId(localId);

        if (!snapshot) {
          setMpLatestChat(null);
          sceneRef.current?.syncRemoteRacers([], null);
          sceneRef.current?.syncStartGrid(null);
          lastMpPhaseRef.current = 'idle';
          lastMpRoomCodeRef.current = null;
          lastMpCourseRef.current = null;
          lastMpCountdownEndRef.current = null;
          lastMpSettingsSigRef.current = '';
          return;
        }

        // Compute live rank badges for 3D floating nameplates
        const sorted = sortRaceStandings(snapshot.players);
        const ranksById = new Map<string, number>();
        sorted.forEach((p, idx) => ranksById.set(p.id, idx + 1));
        sceneRef.current?.syncRemoteRacers(snapshot.players, localId, ranksById);

        // Synchronize beach, course, laps, sand & wind across ALL players in the salon
        const s = snapshot.settings;
        const marks = getMarksForCourseMode(s.courseMode);
        const startMark = marks[0] ?? { x: 0, z: 95 };
        const nextMark = marks[1] ?? { x: 6, z: -135 };
        const me = snapshot.players.find((p) => p.id === localId);

        const sig = `${s.spotId}|${s.courseMode}|${s.laps}|${Math.round(s.windKts)}|${Math.round(s.windDirDeg)}|${s.sandType}`;
        if (sig !== lastMpSettingsSigRef.current) {
          lastMpSettingsSigRef.current = sig;
          if (s.spotId in SPOT_BY_ID) {
            setActiveSpotId(s.spotId as SpotId);
          }
          setCourseMode(s.courseMode);
          setChronoLaps(s.laps);
          setSandType(s.sandType);
          const sim = simRef.current;
          if (sim) {
            sim.wind.speedKts = s.windKts;
            sim.wind.fromDeg = s.windDirDeg;
            sim.setSandType(s.sandType);
            sceneRef.current?.syncCourseMarks(marks, 1);
          }
        }

        // Always keep the 3D beach starting grid & overhead gantry synced with live roster & phase
        sceneRef.current?.syncStartGrid({
          roomCode: snapshot.code,
          startX: startMark.x,
          startZ: startMark.z,
          nextX: nextMark.x,
          nextZ: nextMark.z,
          slotCount: snapshot.players.length,
          localSlot: me ? me.gridSlot : null,
          occupants: snapshot.players.map((p) => ({
            slot: p.gridSlot,
            hullColor: p.hullColor,
            name: p.name,
          })),
          phase: snapshot.phase,
        });

        const isFirstJoin = snapshot.code !== lastMpRoomCodeRef.current;
        const courseChangedInLobby =
          snapshot.phase === 'lobby' &&
          lastMpCourseRef.current !== null &&
          lastMpCourseRef.current !== s.courseMode;
        const returnedToLobby =
          snapshot.phase === 'lobby' &&
          lastMpPhaseRef.current !== 'lobby' &&
          !isFirstJoin;

        // Drop players directly onto their painted starting grid box on the beach when joining/staging!
        if (
          snapshot.phase === 'lobby' &&
          (isFirstJoin || courseChangedInLobby || returnedToLobby)
        ) {
          const sim = simRef.current;
          const gridPose = computeGridStartPose(
            startMark.x,
            startMark.z,
            nextMark.x,
            nextMark.z,
            me?.gridSlot ?? 0,
          );
          if (sim) {
            sim.stopRace();
            sim.paused = false;
            sim.brakingToWind = false;
            sim.resetPosition(gridPose.x, gridPose.z, gridPose.headingRad, false);
            sim.input.sheetTrim = 0.12;
          }
          lastMpCountdownEndRef.current = null;
          if (isFirstJoin) {
            setShowWelcome(false);
            setRaceLobbyOpen(false);
            setActivePanel('play');
            setCameraMode('haute');
            wakeLockRef.current?.setWanted(true, 150);
          }
        } else if (isFirstJoin && snapshot.phase === 'running') {
          // 3rd+ player joining after countdown already ended: drop straight into the live race!
          const sim = simRef.current;
          const gridPose = computeGridStartPose(
            startMark.x,
            startMark.z,
            nextMark.x,
            nextMark.z,
            me?.gridSlot ?? 0,
          );
          if (sim) {
            sim.paused = false;
            sim.brakingToWind = false;
            sim.customRaceMarks = null;
            sim.setActiveGhost([], null);
            sim.startRace(s.courseMode, false, 'quick', s.laps, 0, gridPose);
            activeMarkIdxRef.current = sim.race.nextMarkIndex;
            setActiveMarkIdx(sim.race.nextMarkIndex);
            sceneRef.current?.syncCourseMarks(marks, sim.race.nextMarkIndex);
          }
          setPeakRaceSpeedKmh(0);
          peakRaceSpeedRef.current = 0;
          setShowWelcome(false);
          setRaceLobbyOpen(false);
          setActivePanel('play');
          setCameraMode(uiModeRef.current === 'mobile' ? 'haute' : 'pilote');
          if (uiModeRef.current === 'mobile' && mobileControlModeRef.current !== 'touch') {
            handleActivateGyro();
          } else {
            wakeLockRef.current?.setWanted(true, 150);
          }
        } else if (isFirstJoin && snapshot.phase === 'finished') {
          const sim = simRef.current;
          const gridPose = computeGridStartPose(
            startMark.x,
            startMark.z,
            nextMark.x,
            nextMark.z,
            me?.gridSlot ?? 0,
          );
          if (sim) {
            sim.stopRace();
            sim.paused = false;
            sim.resetPosition(gridPose.x, gridPose.z, gridPose.headingRad, false);
            sim.input.sheetTrim = 0.12;
          }
          setShowWelcome(false);
          setRaceLobbyOpen(false);
          setActivePanel('play');
          setCameraMode('haute');
        }

        // Synchronized Starting Grid & Countdown launch!
        const isNewCountdown =
          snapshot.phase === 'countdown' &&
          snapshot.countdownEndsAtMs !== null &&
          snapshot.countdownEndsAtMs !== lastMpCountdownEndRef.current;

        if (isNewCountdown) {
          lastMpCountdownEndRef.current = snapshot.countdownEndsAtMs;
          const sim = simRef.current;
          const gridPose = computeGridStartPose(
            startMark.x,
            startMark.z,
            nextMark.x,
            nextMark.z,
            me?.gridSlot ?? 0,
          );
          const remSec = Math.max(
            0.5,
            ((snapshot.countdownEndsAtMs ?? Date.now() + 5000) - client.getSyncedNowMs()) / 1000,
          );

          if (sim) {
            sim.paused = false;
            sim.customRaceMarks = null;
            sim.setActiveGhost([], null);
            sim.startRace(s.courseMode, false, 'quick', s.laps, remSec, gridPose);
            activeMarkIdxRef.current = sim.race.nextMarkIndex;
            setActiveMarkIdx(sim.race.nextMarkIndex);
            sceneRef.current?.syncCourseMarks(marks, sim.race.nextMarkIndex);
          }
          setPeakRaceSpeedKmh(0);
          peakRaceSpeedRef.current = 0;
          setShowWelcome(false);
          setRaceLobbyOpen(false);
          setActivePanel('play');
          setCameraMode(uiModeRef.current === 'mobile' ? 'haute' : 'pilote');
          if (uiModeRef.current === 'mobile' && mobileControlModeRef.current !== 'touch') {
            handleActivateGyro();
          }
        }

        lastMpRoomCodeRef.current = snapshot.code;
        lastMpCourseRef.current = s.courseMode;
        lastMpPhaseRef.current = snapshot.phase;
      },
    });
    mpClientRef.current = client;
    return () => {
      client.dispose();
      mpClientRef.current = null;
    };
  }, [handleActivateGyro]);

  const refreshPublicRooms = useCallback(async () => {
    const client = mpClientRef.current;
    if (!client) return;
    setMpLoadingPublicRooms(true);
    try {
      const list = await client.fetchPublicRooms();
      setMpPublicRooms(list);
    } finally {
      setMpLoadingPublicRooms(false);
    }
  }, []);

  // Poll live public rooms automatically whenever the user opens the Multiplayer modal outside a room
  useEffect(() => {
    if (!raceLobbyOpen || mpRoom) return;
    void refreshPublicRooms();
    const id = window.setInterval(() => {
      void refreshPublicRooms();
    }, 4500);
    return () => window.clearInterval(id);
  }, [raceLobbyOpen, mpRoom, refreshPublicRooms]);

  const handleCreateMultiplayerRoom = useCallback(
    (isPublic = true) => {
      const client = mpClientRef.current;
      const sim = simRef.current;
      if (!client) return;
      ensureAudioReadyOnGesture();
      const activeW = weatherMap[activeSpotId];
      const roomSettings: MultiplayerRoomSettings = {
        spotId: activeSpotId,
        courseMode:
          courseMode === 'triangle' ||
          courseMode === 'test_2' ||
          courseMode === 'test_3' ||
          courseMode === 'isrr_banane' ||
          courseMode === 'isrr_trapeze'
            ? courseMode
            : 'banane',
        laps: chronoLaps,
        windKts: sim ? sim.wind.speedKts : activeW.windKts,
        windDirDeg: sim ? sim.wind.fromDeg : activeW.windFromDeg,
        sandType,
        waitDurationSec: 0,
        isPublic,
      };
      void client.createRoom(buildLocalMultiplayerProfile(), roomSettings).catch(() => {
        // Error surfaced cleanly via onStatusChange
      });
    },
    [
      activeSpotId,
      buildLocalMultiplayerProfile,
      chronoLaps,
      courseMode,
      ensureAudioReadyOnGesture,
      sandType,
      weatherMap,
    ],
  );

  const handleJoinMultiplayerRoom = useCallback(
    (code: string) => {
      const client = mpClientRef.current;
      if (!client) return;
      ensureAudioReadyOnGesture();
      void client.joinRoom(code, buildLocalMultiplayerProfile()).catch(() => {
        // Error surfaced cleanly via onStatusChange
      });
    },
    [buildLocalMultiplayerProfile, ensureAudioReadyOnGesture],
  );

  const handleAlignOnStartGrid = useCallback(() => {
    const room = mpRoomRef.current;
    const sim = simRef.current;
    if (!room || !sim) return;
    const me = room.players.find((p) => p.id === mpLocalIdRef.current);
    const marks = getMarksForCourseMode(room.settings.courseMode);
    const startMark = marks[0] ?? { x: 0, z: 95 };
    const nextMark = marks[1] ?? { x: 6, z: -135 };
    const gridPose = computeGridStartPose(
      startMark.x,
      startMark.z,
      nextMark.x,
      nextMark.z,
      me?.gridSlot ?? 0,
    );
    sim.paused = false;
    sim.brakingToWind = false;
    sim.resetPosition(gridPose.x, gridPose.z, gridPose.headingRad, false);
    sim.input.sheetTrim = 0.12;
  }, []);

  const handleCloseRaceLobbyAndDrive = useCallback(() => {
    setRaceLobbyOpen(false);
    if (mpRoomRef.current) {
      if (simRef.current) simRef.current.paused = false;
      if (showWelcomeRef.current) {
        handleAlignOnStartGrid();
        if (uiModeRef.current === 'mobile' && mobileControlModeRef.current !== 'touch') {
          handleActivateGyro();
        } else {
          wakeLockRef.current?.setWanted(true, 150);
        }
        setShowWelcome(false);
        setActivePanel('play');
        setCameraMode('haute');
      }
    }
  }, [handleActivateGyro, handleAlignOnStartGrid]);

  const activeSpot = SPOT_BY_ID[activeSpotId];
  const activeWeather = weatherMap[activeSpotId];
  const courseMarks = getMarksForCourseMode(courseMode);
  const activeCoursePreset = COURSE_PRESETS.find((c) => c.id === courseMode);
  const bestCourseRecord =
    courseMode !== 'free' ? chronoRecords[`${courseMode}_${chronoLaps}`] ?? null : null;

  return (
    <main className="relative w-full h-[100dvh] overflow-hidden bg-[#0b121e] select-none">
      {/* 100% Unobstructed 3D Beach & Land Yacht Viewport */}
      <div
        ref={viewportRef}
        className="w-full h-full touch-none cursor-grab active:cursor-grabbing"
      />

      {/* Flagship École & Pédagogie Experience (Curriculum, Voice-Over Demo, Drills, Monitor Wind Lab & Passport) */}
      {uiMode === 'novice' && (
        <Suspense fallback={null}>
          <NoviceExperience
          phase={novicePhase}
          activity={noviceActivity}
          telemetry={telemetry}
          demoStepIndex={noviceDemoStep}
          demoPaused={noviceDemoPaused}
          demoAutopilotSteer={noviceDemoControls.steer}
          demoAutopilotSheet={noviceDemoControls.sheet}
          voiceMuted={noviceVoiceMuted}
          practiceStage={novicePracticeStage}
          gustStage={noviceGustStage}
          twoWheelsStage={noviceTwoWheelsStage}
          twoWheelsHoldSec={noviceTwoWheelsHoldSec}
          twoWheelsHeelDeg={noviceTwoWheelsHeelDeg}
          parkingStage={noviceParkingStage}
          parkingDistM={noviceParkingDistM}
          parkingFeedback={noviceParkingFeedback}
          cleanStartStage={noviceCleanStartStage}
          cleanStartStallWarn={noviceCleanStartStallWarn}
          upwindTackStage={noviceUpwindTackStage}
          upwindTackCount={noviceUpwindTackCount}
          upwindDistM={noviceUpwindDistM}
          smoothGybeStage={noviceSmoothGybeStage}
          smoothGybeHud={noviceSmoothGybeHud}
          apparentWindStage={noviceApparentWindStage}
          apparentWindHoldSec={noviceApparentWindHoldSec}
          rightOfWayStage={noviceRightOfWayStage}
          rightOfWayDistM={noviceRightOfWayDistM}
          beachHazardsStage={noviceBeachHazardsStage}
          beachHazardsDistM={noviceBeachHazardsDistM}
          beachHazardsInSoftSand={noviceBeachHazardsInSoftSand}
          finalCourseHud={noviceFinalCourseHud}
          showSailVectors={showSailVectors}
          showWindRose={showWindRose}
          showWindField={showWindField}
          cameraMode={cameraMode}
          labWindKts={labWindKts}
          labWindFromDeg={labWindFromDeg}
          simTimeScale={simTimeScale}
          schoolProgress={schoolProgress}
          stageState={effectiveStageState}
          spotifyActive={spotifyActive}
          onStartDemo={handleStartNoviceDemo}
          onStartPractice={handleStartNovicePractice}
          onJumpDemoStep={handleJumpNoviceDemoStep}
          onToggleDemoPause={handleToggleNoviceDemoPause}
          onToggleVoiceMuted={handleToggleNoviceVoiceMuted}
          onToggleSailVectors={() => setShowSailVectors((v) => !v)}
          onToggleWindRose={() => setShowWindRose((v) => !v)}
          onToggleWindField={() => setShowWindField((v) => !v)}
          onChangeCamera={setCameraMode}
          onChangeLabWindKts={handleChangeLabWindKts}
          onChangeLabWindFromDeg={handleChangeLabWindFromDeg}
          onChangeSimTimeScale={setSimTimeScale}
          onUpdateStudentName={handleUpdateStudentName}
          onUpdateClubName={handleUpdateClubName}
          onRecordQuizScore={handleRecordQuizScore}
          onCompleteWindLab={() => markSchoolModuleDone('wind_lab')}
          onOpenStageModal={(mode) => {
            setStageModalDefaultMode(mode ?? 'student');
            setStageModalOpen(true);
            if (isAuthorizedInstructor) {
              void refreshCloudStages();
              void refreshInstructorsList();
            }
          }}
          onOpenSpotify={handleOpenSpotify}
          onResetPractice={() => {
            keysRef.current.clear();
            directSteerRef.current = null;
            dragSteerRef.current = null;
            directSheetRef.current = null;
            buttonSteerRef.current = 0;
            keySteerRef.current = 0;
            handleStartNovicePractice(noviceActivityRef.current);
          }}
          onRightYacht={handleRightYachtInPlace}
          onTouchSteer={(val) => {
            if (val !== null) {
              dragSteerRef.current = null;
            }
            directSteerRef.current = val;
          }}
          onSheetChange={(val) => {
            if (val === null) {
              directSheetRef.current = null;
              return;
            }
            directSheetRef.current = val;
            if (simRef.current) {
              simRef.current.assistSheet = false;
              simRef.current.brakingToWind = false;
              simRef.current.input.sheetTrim = val;
            }
          }}
          onSwitchUiMode={handleSwitchUiModeClean}
          onOpenIntro={handleEnterNoviceMode}
          finalCourseGhostEnabled={finalCourseGhostEnabled}
          onToggleFinalCourseGhost={() => setFinalCourseGhostEnabled((v) => !v)}
        />
        </Suspense>
      )}

      {/* Live Instructor Broadcast Toast for Connected Students (non-intrusive 1-tap atelier launch) */}
      {uiMode === 'novice' &&
        novicePhase !== 'intro' &&
        effectiveStageState.role === 'student' &&
        effectiveStageState.session?.activeDirective &&
        effectiveStageState.session.directiveSeq > dismissedDirectiveSeq &&
        (() => {
          const directiveId = effectiveStageState.session.activeDirective;
          const alreadyInDirective =
            (novicePhase === 'demo' && directiveId === 'demo') ||
            (novicePhase === 'practice' && noviceActivity === directiveId);
          if (alreadyInDirective) return null;
          const mod = SCHOOL_MODULES.find((m) => m.id === directiveId);
          if (!mod) return null;
          return (
            <div className="fixed top-16 left-1/2 -translate-x-1/2 z-40 max-w-md w-[calc(100%-2rem)] bg-[#f8fafc] border border-sky-300 text-slate-900 rounded-2xl px-4 py-3 shadow-xl flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-sky-800">
                  Consigne moniteur · {effectiveStageState.session.groupName}
                </div>
                <div className="font-display text-sm font-bold text-slate-950 truncate">
                  {mod.number}. {mod.title}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setDismissedDirectiveSeq(effectiveStageState.session?.directiveSeq ?? 0);
                    handleLaunchSchoolModuleFromStage(mod.id);
                  }}
                  className="min-h-[36px] px-3 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  Lancer
                </button>
                <button
                  type="button"
                  aria-label="Ignorer la consigne"
                  onClick={() =>
                    setDismissedDirectiveSeq(effectiveStageState.session?.directiveSeq ?? 0)
                  }
                  className="min-h-[36px] px-2 rounded-lg text-slate-500 hover:bg-slate-200 text-xs font-semibold cursor-pointer"
                >
                  ×
                </button>
              </div>
            </div>
          );
        })()}

      {/* Classroom / Stage QR Code & Locked Instructor Admin Dashboard Modal */}
      {stageModalOpen && (
        <Suspense fallback={null}>
          <SchoolStageModal
        open={stageModalOpen}
        defaultMode={stageModalDefaultMode}
        initialJoinCode={stageUrlCode}
        stageState={effectiveStageState}
        schoolProgress={schoolProgress}
        firebaseUser={clubUser}
        isAuthorizedInstructor={isAuthorizedInstructor}
        checkingInstructorAccess={checkingInstructorAccess}
        instructorsList={instructorsList}
        loadingInstructors={loadingInstructors}
        cloudStages={cloudStages}
        loadingCloudStages={loadingCloudStages}
        voiceClips={voiceClips}
        onSaveVoiceClip={handleSaveVoiceClip}
        onDeleteVoiceClip={handleDeleteVoiceClip}
        onGoogleSignIn={() => handleSignInGoogle(false)}
        onGoogleSignOut={handleSignOutGoogle}
        onAddInstructor={handleAddInstructor}
        onRemoveInstructor={handleRemoveInstructor}
        onCreateCloudStage={handleCreateCloudStage}
        onUpdateCloudStageProgram={handleUpdateCloudStageProgram}
        onOpenCloudStageAsHost={(code) => {
          setCloudStageError(null);
          setActiveCloudStudentStage(null);
          setActiveCloudHostCode(code);
        }}
        onDeleteCloudStage={async (code) => {
          setCloudStageError(null);
          try {
            await deleteCloudStage(code);
            if (activeCloudHostCode === code) setActiveCloudHostCode(null);
            await refreshCloudStages();
          } catch {
            setCloudStageError('Impossible de supprimer cette séance.');
          }
        }}
        onBackToCloudStageList={() => {
          setActiveCloudHostCode(null);
          void refreshCloudStages();
        }}
        onCreateLiveStage={(params) => {
          setActiveCloudHostCode(null);
          setActiveCloudStudentStage(null);
          stageClientRef.current?.createStage(params);
        }}
        onSetDirective={(modId) => {
          if (activeCloudHostCode) {
            void updateCloudStageFields(activeCloudHostCode, { activeDirective: modId }).catch(
              () => setCloudStageError('Impossible de mettre à jour la consigne.'),
            );
          } else {
            stageClientRef.current?.setDirective(modId);
          }
        }}
        onRemoveStudent={(studentId) => {
          if (activeCloudHostCode) {
            void removeCloudStageStudent(activeCloudHostCode, studentId).catch(() =>
              setCloudStageError('Impossible de retirer cet élève.'),
            );
          } else {
            stageClientRef.current?.removeStudent(studentId);
          }
        }}
        onCloseStage={() => {
          if (activeCloudHostCode) {
            const code = activeCloudHostCode;
            void updateCloudStageFields(code, { isOpen: false })
              .then(() => {
                setActiveCloudHostCode(null);
                void refreshCloudStages();
              })
              .catch(() => setCloudStageError('Impossible de fermer cette séance.'));
          } else {
            stageClientRef.current?.closeStage();
          }
        }}
        onJoinCloudStageAsStudent={handleJoinCloudStageAsStudent}
        onJoinCloudStageAsGuest={handleJoinCloudStageAsGuest}
        onJoinLiveStageAsStudent={handleJoinStageAsStudent}
        onLeaveStage={() => {
          if (activeCloudStudentStage) {
            setActiveCloudStudentStage(null);
            try {
              window.localStorage.removeItem('cvbm_cloud_stage_student_code_v1');
            } catch {
              // ignore
            }
          } else {
            stageClientRef.current?.leaveStage();
          }
        }}
        onLaunchModule={handleLaunchSchoolModuleFromStage}
        onClearError={() => {
          setCloudStageError(null);
          stageClientRef.current?.clearError();
        }}
        onClose={() => setStageModalOpen(false)}
      />
        </Suspense>
      )}

      {/* Virtual Regatta-Style Welcome Launch Screen over Live Orbiting 3D Yacht */}
      {showWelcome && uiMode !== 'novice' && (
        <WelcomeOverlay
          uiMode={uiMode}
          mobileControlMode={mobileControlMode}
          assistSheet={assistSheet}
          windChoice={windChoice}
          rideStyle={rideStyle}
          startCamera={startCamera}
          chronoEnabled={chronoEnabled}
          chronoLaps={chronoLaps}
          activeSpotId={activeSpotId}
          weatherMap={weatherMap}
          loadingWeather={loadingWeather}
          customization={customization}
          sandType={sandType}
          autoSandBySpot={autoSandBySpot}
          courseMode={courseMode}
          onChangeUiMode={handleSwitchUiModeClean}
          onChangeMobileControlMode={setMobileControlMode}
          onToggleAssistSheet={() => setAssistSheet((v) => !v)}
          onChangeWindChoice={handleChangeWindChoice}
          onChangeRideStyle={setRideStyle}
          onChangeStartCamera={setStartCamera}
          onToggleChronoEnabled={() => setChronoEnabled((v) => !v)}
          onChangeChronoLaps={setChronoLaps}
          onSelectSpot={(id) => {
            setWindChoice('live');
            handleSelectSpot(id);
          }}
          onRefreshWeather={() => void loadLiveWeather(false, true)}
          onChangeSailSize={(id) =>
            setCustomization((prev) => ({ ...prev, sailSizeId: id }))
          }
          onChangeHullColor={(hex) =>
            setCustomization((prev) => ({ ...prev, hullColor: hex }))
          }
          onChangeSailTheme={(themeId, primaryHex, accentHex) =>
            setCustomization((prev) => ({
              ...prev,
              sailThemeId: themeId,
              sailPrimaryColor: primaryHex,
              sailAccentColor: accentHex,
            }))
          }
          onChangeSailNumber={(num) =>
            setCustomization((prev) => ({ ...prev, sailNumber: num }))
          }
          onSelectSand={handleSelectSand}
          onToggleAutoSand={handleToggleAutoSand}
          onSelectCourseMode={handleSelectCourseMode}
          onStartSailing={handleStartSailing}
          onOpenMultiplayerRace={() => setRaceLobbyOpen(true)}
          dailyChallenge={dailyChallenge}
          incomingChallenge={incomingChallenge}
          pilotName={pilotName}
          clubSignedIn={Boolean(clubUser && clubUser.emailVerified)}
          clubAuthBusy={clubAuthBusy}
          clubAuthError={clubAuthError}
          onChangePilotName={setPilotName}
          onSignInGoogle={() => void handleSignInGoogle(true)}
          onStartDailyChallenge={handleStartDailyChallenge}
          onStartSpeedRun30={handleStartSpeedRun30}
          onAcceptIncomingChallenge={handleAcceptIncomingChallenge}
          onOpenLeaderboard={() => {
            setLeaderboardLapsOverride(null);
            handleOpenLeaderboard(courseMode === 'free' ? 'daily' : 'chrono');
          }}
          gyroStatus={gyroStatus}
          gyroSteer={gyroSteerDisplay}
          gyroSensitivity={gyroSettings.sensitivity}
          gyroInvertSteer={gyroSettings.invertSteer}
          onActivateGyro={handleActivateGyro}
          onCalibrateGyro={handleCalibrateGyro}
          onResetGyroHorizontal={handleResetGyroHorizontal}
          onChangeGyroSensitivity={handleChangeGyroSensitivity}
          onToggleGyroInvert={handleToggleGyroInvert}
        />
      )}

      {/* Active Driving Navigation & HUD (hidden cleanly during Welcome Screen & Novice Mode) */}
      {!showWelcome && uiMode !== 'novice' && (
        <>
          {uiMode === 'mobile' && activePanel === 'play' && telemetry ? (
            <MobileHud
              telemetry={telemetry}
              speedUnit={speedUnit}
              spotName={activeSpot.name}
              cameraMode={cameraMode}
              soundEnabled={soundEnabled}
              showWindField={showWindField}
              controlMode={mobileControlMode}
              gyroStatus={gyroStatus}
              gyroSteer={gyroSteerDisplay}
              gyroSensitivity={gyroSettings.sensitivity}
              gyroInvertSteer={gyroSettings.invertSteer}
              onChangeControlMode={setMobileControlMode}
              onActivateGyro={handleActivateGyro}
              onCalibrateGyro={handleCalibrateGyro}
              onChangeGyroSensitivity={handleChangeGyroSensitivity}
              onToggleGyroInvert={handleToggleGyroInvert}
              onTouchSteer={(val) => {
                if (val !== null) {
                  dragSteerRef.current = null;
                }
                directSteerRef.current = val;
              }}
              onSheetChange={(val) => {
                if (val === null) {
                  if (directSheetRef.current !== null) {
                    gyroRef.current?.syncSheetTrim(directSheetRef.current);
                  }
                  directSheetRef.current = null;
                  return;
                }
                directSheetRef.current = val;
                gyroRef.current?.syncSheetTrim(val);
                if (simRef.current) {
                  if (simRef.current.assistSheet) {
                    simRef.current.assistSheet = false;
                    setAssistSheet(false);
                  }
                  simRef.current.brakingToWind = false;
                  simRef.current.input.sheetTrim = val;
                }
              }}
              onToggleAssistSheet={() => {
                directSheetRef.current = null;
                if (simRef.current) {
                  const next = !simRef.current.assistSheet;
                  simRef.current.assistSheet = next;
                  setAssistSheet(next);
                }
              }}
              onCycleCamera={() => {
                setCameraMode((prev) =>
                  prev === 'haute' ? 'pilote' : prev === 'pilote' ? 'dessus' : 'haute',
                );
              }}
              onResetPosition={handleResetPosition}
              onRightYacht={handleRightYachtInPlace}
              onToggleSound={handleToggleSound}
              onToggleWindField={() => setShowWindField((v) => !v)}
              spotifyActive={spotifyActive}
              onOpenSpotify={handleOpenSpotify}
              onOpenSpots={() => handleSelectPanel('spots')}
              onOpenGarage={() => handleSelectPanel('garage')}
              onOpenWelcome={handleOpenWelcome}
              onSwitchToPc={() => handleSwitchUiModeClean('pc')}
              onSwitchToNovice={handleEnterNoviceMode}
              multiplayerRoomCode={mpRoom?.code ?? null}
              multiplayerCount={mpRoom?.players.length ?? 0}
              onOpenRaceLobby={() => setRaceLobbyOpen(true)}
              onOpenLeaderboard={() => handleOpenLeaderboard('daily')}
              onStartSpeedRun30={handleStartSpeedRun30}
              speedRunActive={speedRunLive.active}
              courseMarks={courseMarks}
              nextMarkIndex={
                telemetry.race.phase !== 'idle'
                  ? telemetry.race.nextMarkIndex
                  : activeMarkIdx
              }
              hullColor={customization.hullColor}
              remoteRacers={
                mpRoom
                  ? mpRoom.players
                      .filter((p) => p.id !== mpLocalId)
                      .map((p) => ({ id: p.id, x: p.x, z: p.z, hullColor: p.hullColor }))
                  : undefined
              }
            />
          ) : null}

          {uiMode === 'pc' && (
            <>
              <TopBar
                activePanel={activePanel}
                cameraMode={cameraMode}
                showWindField={showWindField}
                soundEnabled={soundEnabled}
                spotifyOpen={spotifyOpen}
                spotifyActive={spotifyActive}
                spotName={activeSpot.name}
                spotWindKts={telemetry ? telemetry.trueWindKts : activeWeather.windKts}
                onSelectPanel={handleSelectPanel}
                onOpenWelcome={handleOpenWelcome}
                onSelectCamera={(cam) => setCameraMode(cam)}
                onToggleWindField={() => setShowWindField((v) => !v)}
                onResetPosition={handleResetPosition}
                onToggleSound={handleToggleSound}
                onToggleSpotify={handleToggleSpotify}
                onSwitchToMobile={() => handleSwitchUiModeClean('mobile')}
                onSwitchToNovice={handleEnterNoviceMode}
                multiplayerRoomCode={mpRoom?.code ?? null}
                multiplayerCount={mpRoom?.players.length ?? 0}
                onOpenRaceLobby={() => setRaceLobbyOpen(true)}
                onOpenLeaderboard={() => handleOpenLeaderboard('daily')}
              />

              {telemetry && (
                <>
                  {/* Non-overlapping Left Instrument Rail (guarantees clean layout even on 720p laptops) */}
                  <div className="fixed top-[58px] bottom-3 left-3.5 z-10 flex flex-col justify-between gap-2 pointer-events-none">
                    <TelemetryHud
                      telemetry={telemetry}
                      speedUnit={speedUnit}
                      activeSpot={activeSpot}
                      spotWeather={activeWeather}
                      usingTestBreeze={usingTestBreeze}
                      onToggleUnit={() => setSpeedUnit((u) => (u === 'kmh' ? 'kts' : 'kmh'))}
                      onOpenSpots={() => handleSelectPanel('spots')}
                      onEnableTestBreeze={() => {
                        setUsingTestBreeze(true);
                        syncSpotConditionsToSim(
                          activeSpotId,
                          weatherMap,
                          true,
                          autoSandBySpot,
                          sandType,
                        );
                      }}
                      onJumpToWindiestSpot={handleJumpToWindiestSpot}
                      onRightYacht={handleRightYachtInPlace}
                    />

                    {activePanel !== 'garage' && (
                      <div className="flex flex-col gap-2 pointer-events-none">
                        <WindScaleLegend
                          currentWindKts={telemetry.trueWindKts}
                          showWindField={showWindField}
                          onToggleWindField={() => setShowWindField((v) => !v)}
                        />
                        <SailProfileWidget
                          telemetry={telemetry}
                          sailSizeId={customization.sailSizeId}
                          onSelectSailSize={(id) =>
                            setCustomization((prev) => ({ ...prev, sailSizeId: id }))
                          }
                        />
                      </div>
                    )}
                  </div>

                  {/* Global Tactical Beach & Wind-Gust Minimap (Top-Right) */}
                  {activePanel !== 'garage' && simRef.current && (
                    <BeachMinimap
                      telemetry={telemetry}
                      windConfig={simRef.current.wind}
                      timeSec={simRef.current.timeSec}
                      hullColor={customization.hullColor}
                      courseMode={courseMode}
                      courseMarks={courseMarks}
                      nextMarkIndex={
                        telemetry.race.phase !== 'idle'
                          ? telemetry.race.nextMarkIndex
                          : activeMarkIdx
                      }
                      chronoLaps={chronoLaps}
                      bestCourseTimeSec={bestCourseRecord ? bestCourseRecord.timeSec : null}
                      onSelectCourseMode={handleSelectCourseMode}
                      onChangeChronoLaps={setChronoLaps}
                      onStartChrono={() => handleStartChrono()}
                      onStopChrono={handleStopChrono}
                      remoteRacers={
                        mpRoom
                          ? mpRoom.players
                              .filter((p) => p.id !== mpLocalId)
                              .map((p) => ({ id: p.id, x: p.x, z: p.z, hullColor: p.hullColor }))
                          : undefined
                      }
                    />
                  )}

              {activePanel !== 'garage' && (
                <>
                  <PalonnierWidget
                    telemetry={telemetry}
                    steerFeel="fin"
                    simplified
                    onChangeSteerFeel={() => {}}
                    onDirectSteer={(v) => {
                      directSteerRef.current = v;
                    }}
                    onHoldSteer={(dir) => {
                      buttonSteerRef.current = dir;
                    }}
                    onBrakeToWind={() => {
                      if (simRef.current) {
                        simRef.current.brakingToWind = !simRef.current.brakingToWind;
                      }
                    }}
                    onPushStart={() => simRef.current?.pushStart()}
                  />

                  <SheetRail
                    sheetTrim={telemetry.effectiveSheetTrim}
                    sailFlow={telemetry.sailFlow}
                    assistSheet={telemetry.assistSheet}
                    mouseSheetTracking={false}
                    examLocked={false}
                    drawerOpen={false}
                    rightOffsetPx={14}
                    simplified
                    onSheetChange={(val) => {
                      directSheetRef.current = null;
                      if (simRef.current) {
                        if (simRef.current.assistSheet) {
                          simRef.current.assistSheet = false;
                          setAssistSheet(false);
                        }
                        simRef.current.brakingToWind = false;
                        simRef.current.input.sheetTrim = val;
                      }
                    }}
                    onToggleAssist={() => {
                      directSheetRef.current = null;
                      if (simRef.current) {
                        const next = !simRef.current.assistSheet;
                        simRef.current.assistSheet = next;
                        setAssistSheet(next);
                      }
                    }}
                    onToggleMouseTracking={() => {}}
                    onDumpSheet={() => {
                      directSheetRef.current = null;
                      if (simRef.current) {
                        if (simRef.current.assistSheet) {
                          simRef.current.assistSheet = false;
                          setAssistSheet(false);
                        }
                        simRef.current.input.sheetTrim = 0;
                      }
                    }}
                  />
                </>
              )}
                </>
              )}
            </>
          )}

          {/* Spots & Live Wind + Sand + Real 360° Panorama Selector Modal */}
          {activePanel === 'spots' && (
            <Suspense fallback={null}>
              <SpotsModal
                activeSpotId={activeSpotId}
                weatherMap={weatherMap}
                loadingWeather={loadingWeather}
                sandType={sandType}
                autoSandBySpot={autoSandBySpot}
                usingTestBreeze={usingTestBreeze}
                panoramasBySpot={panoramasBySpot}
                panoramaStorageNotice={panoramaStorageNotice}
                onSelectSpot={handleSelectSpot}
                onRefreshWeather={() => void loadLiveWeather(false, true)}
                onSelectSand={handleSelectSand}
                onToggleAutoSand={handleToggleAutoSand}
                onToggleTestBreeze={handleToggleTestBreeze}
                onImportPanorama={handleSetSpotPanorama}
                onUpdatePanorama={handleUpdateSpotPanorama}
                onClearPanorama={handleClearSpotPanorama}
                onClose={() => handleSelectPanel('play')}
              />
            </Suspense>
          )}

          {/* Yacht Customization Garage Panel (with live 360° 3D orbit) */}
          {activePanel === 'garage' && (
            <Suspense fallback={null}>
              <GaragePanel
                customization={customization}
                currentWindKts={telemetry ? telemetry.trueWindKts : activeWeather.windKts}
                onChangeSailSize={(id) =>
                  setCustomization((prev) => ({ ...prev, sailSizeId: id }))
                }
                onChangeHullColor={(hex) =>
                  setCustomization((prev) => ({ ...prev, hullColor: hex }))
                }
                onChangeSailTheme={(themeId, primaryHex, accentHex) =>
                  setCustomization((prev) => ({
                    ...prev,
                    sailThemeId: themeId,
                    sailPrimaryColor: primaryHex,
                    sailAccentColor: accentHex,
                  }))
                }
                onChangeSailNumber={(num) =>
                  setCustomization((prev) => ({ ...prev, sailNumber: num }))
                }
                onClose={() => handleSelectPanel('play')}
              />
            </Suspense>
          )}
          {/* Unified Countdown, Milestone Flashes, Speed 30s, 2-Wheel Gauge & Finish Screens (BOTH Mobile & PC!) */}
          {telemetry &&
            activePanel === 'play' &&
            (!mpRoom || telemetry.race.phase === 'running') && (
              <RaceChronoOverlay
                uiMode={uiMode === 'mobile' ? 'mobile' : 'pc'}
                telemetry={telemetry}
                courseMode={courseMode}
                courseName={activeCoursePreset?.name ?? 'Parcours'}
                isDailyChallengeRun={isDailyChallengeRun}
                courseMarks={courseMarks}
                peakSpeedKmh={peakRaceSpeedKmh}
                isNewBest={isNewBestChrono}
                milestoneFlash={milestoneFlash}
                freeLapFinish={mpRoom ? null : freeLapFinish}
                speedRunLive={speedRunLive}
                speedRunFinish={mpRoom ? null : speedRunFinish}
                twoWheelActiveSec={twoWheelActiveSec}
                bestTwoWheelSec={localClubRecords.bestTwoWheelSec}
                clubSignedIn={Boolean(clubUser && clubUser.emailVerified)}
                clubAuthBusy={clubAuthBusy}
                clubAuthError={clubAuthError}
                clubPublishStatus={clubPublishStatus}
                shareFeedback={shareFeedback}
                onShareResult={(kind) => void handleShareResult(kind)}
                onOpenLeaderboard={(tab) => {
                  setLeaderboardLapsOverride(
                    freeLapFinish ? 1 : telemetry.race.phase === 'finished' ? telemetry.race.totalLaps : null,
                  );
                  handleOpenLeaderboard(tab);
                }}
                onSignInAndPublish={() => void handleSignInGoogle(true)}
                onRestartChrono={() =>
                  handleStartChrono(courseMode, chronoLaps, isDailyChallengeRun)
                }
                onStopChrono={handleStopChrono}
                onRestartSpeedRun={handleStartSpeedRun30}
                onStopSpeedRun={handleStopSpeedRun}
                onDismissFreeFinish={() => {
                  setFreeLapFinish(null);
                  freeLapStartMsRef.current = performance.now();
                  freeLapPeakKmhRef.current = 0;
                }}
                onStartChronoFromFree={() => {
                  setFreeLapFinish(null);
                  setChronoEnabled(true);
                  handleStartChrono(courseMode, chronoLaps, false);
                }}
                onOpenWelcome={handleOpenWelcome}
                ghostMode={ghostMode}
                hasPersonalGhost={Boolean(
                  chronoRecordsRef.current[`${courseMode}_${chronoLaps}`]?.ghost?.length,
                )}
                onCycleGhostMode={handleCycleGhostMode}
              />
            )}

          {/* Live Multiplayer Standings, Beach Staging Grid Bar, Synchronized Countdown & Podium (PC + Mobile) */}
          {mpRoom && activePanel === 'play' && (
            <Suspense fallback={null}>
              <MultiplayerHud
                uiMode={uiMode === 'mobile' ? 'mobile' : 'pc'}
                room={mpRoom}
                localPlayerId={mpLocalId}
                syncedNowMs={() => mpClientRef.current?.getSyncedNowMs() ?? Date.now()}
                latestChat={mpLatestChat}
                onOpenLobby={() => setRaceLobbyOpen(true)}
                onToggleReady={(ready) => mpClientRef.current?.setReady(ready)}
                onSendChat={(text) => mpClientRef.current?.sendChat(text)}
                onStartRace={() => mpClientRef.current?.startRace(5, false)}
                onReturnToLobby={() => mpClientRef.current?.returnToLobby()}
                onExtendWaitTimer={(extraSec) => mpClientRef.current?.extendWaitTimer(extraSec)}
                onSetWaitTimer={(waitSec) => mpClientRef.current?.setWaitTimer(waitSec)}
                onAlignOnGrid={handleAlignOnStartGrid}
                onLeaveRoom={() => {
                  mpClientRef.current?.leaveRoom();
                  simRef.current?.stopRace();
                }}
              />
            </Suspense>
          )}
        </>
      )}

      {/* Club Leaderboard & Daily Challenge Modal (accessible from Welcome, Finish, Mobile Menu & PC TopBar) */}
      {leaderboardOpen && (
        <Suspense fallback={null}>
          <LeaderboardModal
            dailyChallenge={dailyChallenge}
            localRecords={localClubRecords}
            clubUser={clubUser}
            authBusy={clubAuthBusy}
            authError={clubAuthError}
            initialTab={leaderboardTab}
            initialCourseId={courseMode === 'free' ? 'test_3' : courseMode}
            initialLaps={leaderboardLapsOverride ?? chronoLaps}
            onSignInGoogle={() => void handleSignInGoogle(true)}
            onSignOutGoogle={() => void handleSignOutGoogle()}
            onLaunchDailyChallenge={handleStartDailyChallenge}
            onLaunchSpeed30={handleStartSpeedRun30}
            onLaunchCourseChrono={handleLaunchCourseFromLeaderboard}
            onClose={() => setLeaderboardOpen(false)}
          />
        </Suspense>
      )}

      {/* Multiplayer Race Lobby Modal (accessible from Welcome, PC TopBar, and Mobile HUD) */}
      {raceLobbyOpen && (
        <Suspense fallback={null}>
          <RaceLobbyModal
            pilotName={pilotName}
            initialJoinCode={initialInviteCode}
            room={mpRoom}
            localPlayerId={mpLocalId}
            connecting={mpConnecting}
            transport={mpTransport}
            error={mpError}
            publicRooms={mpPublicRooms}
            loadingPublicRooms={mpLoadingPublicRooms}
            onRefreshPublicRooms={() => void refreshPublicRooms()}
            syncedNowMs={() => mpClientRef.current?.getSyncedNowMs() ?? Date.now()}
            onChangePilotName={setPilotName}
            onCreateRoom={handleCreateMultiplayerRoom}
            onJoinRoom={handleJoinMultiplayerRoom}
            onUpdateSettings={(partial) => mpClientRef.current?.updateSettings(partial)}
            onSetWaitTimer={(waitSec) => mpClientRef.current?.setWaitTimer(waitSec)}
            onExtendWaitTimer={(extraSec) => mpClientRef.current?.extendWaitTimer(extraSec)}
            onToggleReady={(ready) => mpClientRef.current?.setReady(ready)}
            onSendChat={(text) => mpClientRef.current?.sendChat(text)}
            onStartRace={(force) => mpClientRef.current?.startRace(5, Boolean(force))}
            onReturnToLobby={() => mpClientRef.current?.returnToLobby()}
            onLeaveRoom={() => {
              mpClientRef.current?.leaveRoom();
              simRef.current?.stopRace();
            }}
            onClose={handleCloseRaceLobbyAndDrive}
          />
        </Suspense>
      )}

      {/* Non-intrusive Spotify Mini-Player (Spin Doctors + Custom Club Playlist URL) */}
      {(spotifyOpen || spotifyActive) && (
        <Suspense fallback={null}>
          <SpotifyMiniPlayer
            open={spotifyOpen}
            activeSession={spotifyActive}
            onOpen={handleOpenSpotify}
            onMinimize={() => setSpotifyOpen(false)}
            onStopAndClose={() => {
              setSpotifyOpen(false);
              setSpotifyActive(false);
            }}
          />
        </Suspense>
      )}
      {/* Offline Beach Indicator Banner */}
      <OfflineIndicator />
    </main>
  );
}

export default App;
