import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BeachMinimap } from './components/BeachMinimap';
import { GaragePanel } from './components/GaragePanel';
import { MobileHud } from './components/MobileHud';
import { MultiplayerHud } from './components/MultiplayerHud';
import { PalonnierWidget } from './components/PalonnierWidget';
import {
  type FreeLapFinishSummary,
  RaceChronoOverlay,
  type RaceMilestoneFlash,
} from './components/RaceChronoOverlay';
import { RaceLobbyModal } from './components/RaceLobbyModal';
import { SailProfileWidget } from './components/SailProfileWidget';
import { SheetRail } from './components/SheetRail';
import { SpotsModal } from './components/SpotsModal';
import { TelemetryHud } from './components/TelemetryHud';
import { type ActivePanel, TopBar } from './components/TopBar';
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
  type GyroStatus,
  type MobileControlMode,
  MobileGyroController,
} from './sim/mobileMotion';
import { MultiplayerRaceClient } from './sim/multiplayerClient';
import {
  computeGridStartPose,
  type MultiplayerProfile,
  type MultiplayerRoomSettings,
  type MultiplayerTransportKind,
  type RaceRoomSnapshot,
  sanitizePilotName,
  sanitizeRoomCode,
  sortRaceStandings,
} from './sim/multiplayerTypes';
import { LandYachtSimulation } from './sim/physics';
import { ScreenWakeLockManager } from './sim/wakeLock';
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
const PANORAMA_STORAGE_KEY = 'cvbm_spot_panoramas_v1';
const UI_MODE_STORAGE_KEY = 'cvbm_ui_mode_v1';
const PILOT_NAME_STORAGE_KEY = 'cvbm_pilot_name_v1';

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
    const raw = window.localStorage.getItem(UI_MODE_STORAGE_KEY);
    if (raw === 'pc' || raw === 'mobile') return raw;
  } catch {
    // ignore storage access errors
  }
  return detectDefaultUiMode();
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
  hullColor: '#1162c7',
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
  const dragSteerRef = useRef<number | null>(null);
  const prevDriveCamRef = useRef<CameraMode>('haute');
  const showWelcomeRef = useRef<boolean>(true);
  const activePanelRef = useRef<ActivePanel>('play');
  const courseModeRef = useRef<QuickCourseMode>('test_2');
  const activeMarkIdxRef = useRef<number>(1);
  const chronoRecordsRef = useRef<ChronoRecordsMap>(loadSavedChronoRecords());
  const peakRaceSpeedRef = useRef<number>(0);
  const prevSoloRacePhaseRef = useRef<string>('idle');
  const freeLapStartMsRef = useRef<number>(0);
  const freeLapPeakKmhRef = useRef<number>(0);
  const freeLapCountRef = useRef<number>(0);
  const flashTimerRef = useRef<number | null>(null);
  const flashSeqRef = useRef<number>(0);

  const [showWelcome, setShowWelcome] = useState<boolean>(true);
  const [customization, setCustomization] = useState<YachtCustomization>(() =>
    loadSavedCustomization(),
  );
  const [activeSpotId, setActiveSpotId] = useState<SpotId>('lestrevet');
  const [weatherMap, setWeatherMap] = useState<Record<SpotId, SpotLiveWeather>>(() =>
    buildInitialWeatherMap(),
  );
  const [loadingWeather, setLoadingWeather] = useState<boolean>(true);
  const [sandType, setSandType] = useState<SandType>('lisse');
  const [autoSandBySpot, setAutoSandBySpot] = useState<boolean>(true);
  const [usingTestBreeze, setUsingTestBreeze] = useState<boolean>(false);
  const [courseMode, setCourseMode] = useState<QuickCourseMode>('test_2');
  const [chronoEnabled, setChronoEnabled] = useState<boolean>(false);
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
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);
  const [speedUnit, setSpeedUnit] = useState<SpeedUnit>('kmh');
  const [telemetry, setTelemetry] = useState<SimTelemetry | null>(null);
  const [panoramasBySpot, setPanoramasBySpot] = useState<PanoramasBySpotMap>(() =>
    loadSavedPanoramas(),
  );
  const [panoramaStorageNotice, setPanoramaStorageNotice] = useState<string | null>(null);

  const [uiMode, setUiMode] = useState<AppUiMode>(() => loadSavedUiMode());
  const [mobileControlMode, setMobileControlMode] = useState<MobileControlMode>('gyro_full');
  const [assistSheet, setAssistSheet] = useState<boolean>(false);
  const [windChoice, setWindChoice] = useState<WindChoicePreset>('live');
  const [rideStyle, setRideStyle] = useState<RideStylePreset>('normal');
  const [startCamera, setStartCamera] = useState<StartCameraChoice>(() =>
    loadSavedUiMode() === 'mobile' ? 'haute' : 'pilote',
  );
  const [gyroStatus, setGyroStatus] = useState<GyroStatus>('idle');
  const [gyroSteerDisplay, setGyroSteerDisplay] = useState<number>(0);
  const wakeLockRef = useRef<ScreenWakeLockManager | null>(null);

  // Multiplayer Race Mode state
  const [pilotName, setPilotName] = useState<string>(() => loadSavedPilotName());
  const [initialInviteCode] = useState<string>(() => getInviteCodeFromUrl());
  const [raceLobbyOpen, setRaceLobbyOpen] = useState<boolean>(() => getInviteCodeFromUrl().length >= 3);
  const [mpRoom, setMpRoom] = useState<RaceRoomSnapshot | null>(null);
  const [mpLocalId, setMpLocalId] = useState<string | null>(null);
  const [mpConnecting, setMpConnecting] = useState<boolean>(false);
  const [mpTransport, setMpTransport] = useState<MultiplayerTransportKind>('offline');
  const [mpError, setMpError] = useState<string | null>(null);

  const mpClientRef = useRef<MultiplayerRaceClient | null>(null);
  const mpRoomRef = useRef<RaceRoomSnapshot | null>(null);
  const mpLocalIdRef = useRef<string | null>(null);
  const lastMpPhaseRef = useRef<string>('idle');
  const lastMpCountdownEndRef = useRef<number | null>(null);
  const lastMpSettingsSigRef = useRef<string>('');
  const lastStandingsRefreshRef = useRef<number>(0);

  const gyroRef = useRef<MobileGyroController | null>(null);
  const uiModeRef = useRef<AppUiMode>(uiMode);
  const mobileControlModeRef = useRef<MobileControlMode>(mobileControlMode);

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

  const handleActivateGyro = useCallback(() => {
    if (!gyroRef.current) {
      gyroRef.current = new MobileGyroController({
        onStatusChange: (status) => setGyroStatus(status),
        onReading: (r) => setGyroSteerDisplay(r.steer),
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
        const s = simRef.current;
        if (!s) return;
        const marks = s.getActiveCourseMarks();
        activeMarkIdxRef.current = s.race.nextMarkIndex;
        setActiveMarkIdx(s.race.nextMarkIndex);
        sceneRef.current?.syncCourseMarks(marks, s.race.nextMarkIndex);

        if (raceFinished) {
          if (mpRoomRef.current && mpClientRef.current) {
            mpClientRef.current.reportFinish(s.race.elapsedSec);
          }
          if (record) {
            const recKey = `${record.courseId}_${s.race.totalLaps}`;
            const prev = chronoRecordsRef.current[recKey];
            const beatRecord = !prev || record.timeSec < prev.timeSec;
            setIsNewBestChrono(beatRecord);
            if (beatRecord) {
              const updated: ChronoRecordsMap = {
                ...chronoRecordsRef.current,
                [recKey]: record,
              };
              chronoRecordsRef.current = updated;
              setChronoRecords(updated);
              try {
                window.localStorage.setItem(CHRONO_STORAGE_KEY, JSON.stringify(updated));
              } catch {
                // ignore quota errors
              }
            }
          }
        } else if (lapCompleted) {
          const isFinalLap = s.race.currentLap === s.race.totalLaps && s.race.totalLaps > 1;
          triggerMilestoneFlash(
            isFinalLap ? 'DERNIER TOUR !' : `TOUR ${s.race.currentLap}/${s.race.totalLaps}`,
            isFinalLap ? 'Dernière boucle avant l’arrivée' : 'Cap sur la prochaine bouée',
            isFinalLap ? 'amber' : 'emerald',
            1800,
          );
        } else {
          const nextMark = marks[s.race.nextMarkIndex];
          triggerMilestoneFlash(
            'BOUÉE VALIDÉE',
            nextMark ? `Cap sur ${nextMark.label}` : undefined,
            'sky',
            1350,
          );
        }
      },
    });
    sim.assistSheet = false;
    sim.autoReleaseConfig.enabled = false;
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

          // Refresh live standings HUD gently ~3 Hz without thrashing React
          const nowMs = performance.now();
          if (nowMs - lastStandingsRefreshRef.current > 360) {
            lastStandingsRefreshRef.current = nowMs;
            const snap = client.getSnapshot();
            if (snap) {
              setMpRoom({ ...snap, players: snap.players.map((p) => ({ ...p })) });
            }
          }
        }

        // Solo timed race countdown -> running flash ("TOP DÉPART !")
        if (
          prevSoloRacePhaseRef.current === 'countdown' &&
          t.race.phase === 'running' &&
          !mpRoomRef.current
        ) {
          triggerMilestoneFlash('TOP DÉPART !', 'C’est parti !', 'emerald', 1300);
        }
        prevSoloRacePhaseRef.current = t.race.phase;

        // In non-chrono free buoy sailing, advance active buoy highlight automatically + celebrate completed loop!
        const mode = courseModeRef.current;
        if (mode !== 'free' && t.race.phase === 'idle' && !showWelcomeRef.current) {
          if (t.speedKmh > freeLapPeakKmhRef.current) {
            freeLapPeakKmhRef.current = t.speedKmh;
          }
          const marks = getMarksForCourseMode(mode);
          const idx = activeMarkIdxRef.current;
          const target = marks[idx];
          if (target && Math.hypot(t.x - target.x, t.z - target.z) <= target.radiusM + 4) {
            const nextIdx = (idx + 1) % marks.length;
            activeMarkIdxRef.current = nextIdx;
            setActiveMarkIdx(nextIdx);
            sceneRef.current?.syncCourseMarks(marks, nextIdx);

            if (idx === 0) {
              // Completed a full loop back across the Start/Finish buoy!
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
              freeLapStartMsRef.current = nowMs;
              freeLapPeakKmhRef.current = t.speedKmh;
            } else {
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
    controller.showVectors = false;
    controller.syncSpotLandscape(activeSpotId);
    const initialPano = panoramasBySpot[activeSpotId];
    if (initialPano) {
      controller.setCustomPanorama(initialPano.dataUrl, {
        rotationDeg: initialPano.rotationDeg,
        horizonOffsetDeg: initialPano.horizonOffsetDeg,
        hide3dReliefs: initialPano.hide3dReliefs,
      });
    }
    controller.syncCourseMarks(getMarksForCourseMode(courseModeRef.current), activeMarkIdxRef.current);
    sceneRef.current = controller;

    // Continuous 60 Hz progressive keyboard/button input loop (realistic footbar feel!)
    let inputRaf = 0;
    let lastMs = performance.now();
    const stepInput = () => {
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastMs) / 1000));
      lastMs = now;

      const s = simRef.current;
      if (s && !showWelcomeRef.current) {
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

        if (
          gyroReading?.hasSignal &&
          mobileControlModeRef.current === 'gyro_full' &&
          !s.assistSheet
        ) {
          s.brakingToWind = false;
          s.input.sheetTrim = gyroReading.sheetTrim;
        }

        if (easeOut || sheetIn) {
          s.assistSheet = false;
          s.brakingToWind = false;
          const delta = (sheetIn ? 1 : -1) * dt * 0.78;
          s.input.sheetTrim = Math.max(0, Math.min(1, s.input.sheetTrim + delta));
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

  // Fetch live real-world wind for all French spots on mount
  const loadLiveWeather = useCallback(
    async (autoPickBest: boolean) => {
      setLoadingWeather(true);
      const fresh = await fetchAllSpotsLiveWeather();
      setWeatherMap(fresh);
      setLoadingWeather(false);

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

  // Sync camera, welcome showcase orbit, and wind field settings to 3D scene
  useEffect(() => {
    if (sceneRef.current) {
      sceneRef.current.cameraMode = cameraMode;
      sceneRef.current.welcomeOrbit = showWelcome;
      sceneRef.current.showWindField = showWindField;
    }
  }, [cameraMode, showWelcome, showWindField]);

  // Sync course buoys to 3D scene whenever courseMode changes
  useEffect(() => {
    const marks = getMarksForCourseMode(courseMode);
    const startIdx = marks.length > 1 ? 1 : 0;
    setActiveMarkIdx(startIdx);
    activeMarkIdxRef.current = startIdx;
    sceneRef.current?.syncCourseMarks(marks, startIdx);
  }, [courseMode]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      if (showWelcomeRef.current) return;

      if (
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'Space'
      ) {
        e.preventDefault();
      }

      keysRef.current.add(e.code);

      const sim = simRef.current;
      if (!sim) return;

      if (e.code === 'KeyX') {
        sim.assistSheet = false;
        sim.input.sheetTrim = 0;
      } else if (e.code === 'KeyR') {
        if (sim.capsized) {
          sim.rightYacht();
        } else {
          sim.resetForCurrentWind(true);
        }
      } else if (e.code === 'Space') {
        sim.brakingToWind = !sim.brakingToWind;
      } else if (e.code === 'KeyV') {
        setCameraMode((prev) => {
          const idx = CAMERA_CYCLE.indexOf(prev);
          return CAMERA_CYCLE[(idx + 1) % CAMERA_CYCLE.length];
        });
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
    };

    const onWheel = (e: WheelEvent) => {
      const zoomed = sceneRef.current?.adjustCameraZoom(e.deltaY);
      if (
        !zoomed &&
        simRef.current &&
        !showWelcomeRef.current &&
        activePanelRef.current === 'play'
      ) {
        // Tactile scroll-wheel sheet control in driving views: scroll down = border, scroll up = choquer
        simRef.current.assistSheet = false;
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
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('wheel', onWheel);
    };
  }, []);

  const handleStartChrono = useCallback(
    (targetMode?: QuickCourseMode, lapsCount?: number) => {
      const sim = simRef.current;
      if (!sim) return;
      const resolvedMode = targetMode ?? (courseModeRef.current === 'free' ? 'banane' : courseModeRef.current);
      if (resolvedMode === 'free') return;
      const laps = lapsCount ?? chronoLaps;

      const recKey = `${resolvedMode}_${laps}`;
      const saved = chronoRecordsRef.current[recKey];
      sim.setActiveGhost(saved ? saved.ghost : [], saved ? saved.timeSec : null);

      peakRaceSpeedRef.current = 0;
      setPeakRaceSpeedKmh(0);
      setIsNewBestChrono(false);
      setFreeLapFinish(null);
      sim.paused = false;
      sim.startRace(resolvedMode, false, 'quick', laps);

      const marks = sim.getActiveCourseMarks();
      activeMarkIdxRef.current = sim.race.nextMarkIndex;
      setActiveMarkIdx(sim.race.nextMarkIndex);
      sceneRef.current?.syncCourseMarks(marks, sim.race.nextMarkIndex);
    },
    [chronoLaps],
  );

  const handleStopChrono = useCallback(() => {
    simRef.current?.stopRace();
    setIsNewBestChrono(false);
    setFreeLapFinish(null);
  }, []);

  const handleSelectCourseMode = useCallback((mode: QuickCourseMode) => {
    setCourseMode(mode);
    setFreeLapFinish(null);
    freeLapStartMsRef.current = performance.now();
    freeLapPeakKmhRef.current = 0;
    freeLapCountRef.current = 0;
    if (simRef.current && simRef.current.race.phase !== 'idle') {
      simRef.current.stopRace();
    }
  }, []);

  const handleStartSailing = useCallback(() => {
    const sim = simRef.current;
    setFreeLapFinish(null);
    freeLapStartMsRef.current = performance.now();
    freeLapPeakKmhRef.current = 0;
    freeLapCountRef.current = 0;
    if (sim) {
      sim.paused = false;
      sim.assistSheet = assistSheet;
      if (courseModeRef.current !== 'free' && chronoEnabled) {
        handleStartChrono(courseModeRef.current, chronoLaps);
      } else {
        sim.stopRace();
        const preset = COURSE_PRESETS.find((c) => c.id === courseModeRef.current);
        if (preset) {
          sim.resetPosition(preset.spawn.x, preset.spawn.z, preset.spawn.headingRad, true);
          activeMarkIdxRef.current = 1;
          setActiveMarkIdx(1);
          sceneRef.current?.syncCourseMarks(preset.marks, 1);
        } else {
          sim.resetForCurrentWind(true);
        }
      }
    }
    // CRITICAL FOR iOS SAFARI: Request gyroscope permission FIRST in the click gesture,
    // then arm Screen Wake Lock slightly after so iOS doesn't drop the permission prompt.
    if (uiModeRef.current === 'mobile' && mobileControlModeRef.current !== 'touch') {
      handleActivateGyro();
    } else {
      wakeLockRef.current?.setWanted(true, 150);
    }
    setShowWelcome(false);
    setActivePanel('play');
    setCameraMode(startCamera);
  }, [assistSheet, chronoEnabled, chronoLaps, handleActivateGyro, handleStartChrono, startCamera]);

  const handleOpenWelcome = useCallback(() => {
    const sim = simRef.current;
    setFreeLapFinish(null);
    setMilestoneFlash(null);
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
      onSnapshot: (snapshot, localId) => {
        mpRoomRef.current = snapshot;
        mpLocalIdRef.current = localId;
        setMpRoom(snapshot ? { ...snapshot, players: snapshot.players.map((p) => ({ ...p })) } : null);
        setMpLocalId(localId);

        if (!snapshot) {
          sceneRef.current?.syncRemoteRacers([], null);
          lastMpPhaseRef.current = 'idle';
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
            const marks = getMarksForCourseMode(s.courseMode);
            sceneRef.current?.syncCourseMarks(marks, 1);
          }
        }

        // Synchronized Starting Grid & Countdown launch!
        const isNewCountdown =
          snapshot.phase === 'countdown' &&
          snapshot.countdownEndsAtMs !== null &&
          snapshot.countdownEndsAtMs !== lastMpCountdownEndRef.current;

        if (isNewCountdown) {
          lastMpCountdownEndRef.current = snapshot.countdownEndsAtMs;
          const sim = simRef.current;
          const me = snapshot.players.find((p) => p.id === localId);
          const marks = getMarksForCourseMode(s.courseMode);
          const startMark = marks[0] ?? { x: 0, z: 120 };
          const nextMark = marks[1] ?? { x: 0, z: -120 };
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
        } else if (snapshot.phase === 'lobby' && lastMpPhaseRef.current !== 'lobby') {
          lastMpCountdownEndRef.current = null;
          simRef.current?.stopRace();
        }

        lastMpPhaseRef.current = snapshot.phase;
      },
    });
    mpClientRef.current = client;
    return () => {
      client.dispose();
      mpClientRef.current = null;
    };
  }, [handleActivateGyro]);

  const handleCreateMultiplayerRoom = useCallback(() => {
    const client = mpClientRef.current;
    const sim = simRef.current;
    if (!client) return;
    const activeW = weatherMap[activeSpotId];
    const roomSettings: MultiplayerRoomSettings = {
      spotId: activeSpotId,
      courseMode:
        courseMode === 'triangle' || courseMode === 'test_2' || courseMode === 'test_3'
          ? courseMode
          : 'banane',
      laps: chronoLaps,
      windKts: sim ? sim.wind.speedKts : activeW.windKts,
      windDirDeg: sim ? sim.wind.fromDeg : activeW.windFromDeg,
      sandType,
    };
    void client.createRoom(buildLocalMultiplayerProfile(), roomSettings).catch(() => {
      // Error surfaced cleanly via onStatusChange
    });
  }, [activeSpotId, buildLocalMultiplayerProfile, chronoLaps, courseMode, sandType, weatherMap]);

  const handleJoinMultiplayerRoom = useCallback(
    (code: string) => {
      const client = mpClientRef.current;
      if (!client) return;
      void client.joinRoom(code, buildLocalMultiplayerProfile()).catch(() => {
        // Error surfaced cleanly via onStatusChange
      });
    },
    [buildLocalMultiplayerProfile],
  );

  const handleCloseRaceLobbyAndDrive = useCallback(() => {
    setRaceLobbyOpen(false);
    if (mpRoomRef.current && showWelcomeRef.current) {
      const sim = simRef.current;
      if (sim) {
        sim.paused = false;
        sim.assistSheet = assistSheet;
        sim.resetForCurrentWind(true);
      }
      if (uiModeRef.current === 'mobile' && mobileControlModeRef.current !== 'touch') {
        handleActivateGyro();
      } else {
        wakeLockRef.current?.setWanted(true, 150);
      }
      setShowWelcome(false);
      setActivePanel('play');
      setCameraMode(startCamera);
    }
  }, [assistSheet, handleActivateGyro, startCamera]);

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

      {/* Virtual Regatta-Style Welcome Launch Screen over Live Orbiting 3D Yacht */}
      {showWelcome && (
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
          onChangeUiMode={(mode) => {
            setUiMode(mode);
            setStartCamera(mode === 'mobile' ? 'haute' : 'pilote');
          }}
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
          onRefreshWeather={() => void loadLiveWeather(false)}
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
        />
      )}

      {/* Active Driving Navigation & HUD (hidden cleanly during Welcome Screen) */}
      {!showWelcome && (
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
              onChangeControlMode={setMobileControlMode}
              onActivateGyro={handleActivateGyro}
              onCalibrateGyro={handleCalibrateGyro}
              onTouchSteer={(val) => {
                directSteerRef.current = val;
              }}
              onSheetChange={(val) => {
                if (simRef.current) {
                  simRef.current.assistSheet = false;
                  simRef.current.brakingToWind = false;
                  simRef.current.input.sheetTrim = val;
                }
              }}
              onToggleAssistSheet={() => {
                if (simRef.current) {
                  simRef.current.assistSheet = !simRef.current.assistSheet;
                }
              }}
              onCycleCamera={() => {
                setCameraMode((prev) =>
                  prev === 'haute' ? 'pilote' : prev === 'pilote' ? 'dessus' : 'haute',
                );
              }}
              onResetPosition={handleResetPosition}
              onToggleSound={handleToggleSound}
              onToggleWindField={() => setShowWindField((v) => !v)}
              onOpenSpots={() => handleSelectPanel('spots')}
              onOpenGarage={() => handleSelectPanel('garage')}
              onOpenWelcome={handleOpenWelcome}
              onSwitchToPc={() => setUiMode('pc')}
              multiplayerRoomCode={mpRoom?.code ?? null}
              multiplayerCount={mpRoom?.players.length ?? 0}
              onOpenRaceLobby={() => setRaceLobbyOpen(true)}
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
                spotName={activeSpot.name}
                spotWindKts={telemetry ? telemetry.trueWindKts : activeWeather.windKts}
                onSelectPanel={handleSelectPanel}
                onOpenWelcome={handleOpenWelcome}
                onSelectCamera={(cam) => setCameraMode(cam)}
                onToggleWindField={() => setShowWindField((v) => !v)}
                onResetPosition={handleResetPosition}
                onToggleSound={handleToggleSound}
                onSwitchToMobile={() => {
                  setUiMode('mobile');
                  if (mobileControlModeRef.current !== 'touch') {
                    handleActivateGyro();
                  }
                }}
                multiplayerRoomCode={mpRoom?.code ?? null}
                multiplayerCount={mpRoom?.players.length ?? 0}
                onOpenRaceLobby={() => setRaceLobbyOpen(true)}
              />

              {telemetry && (
                <>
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
                onRightYacht={() => simRef.current?.rightYacht()}
              />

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
                <WindScaleLegend
                  currentWindKts={telemetry.trueWindKts}
                  showWindField={showWindField}
                  onToggleWindField={() => setShowWindField((v) => !v)}
                />
              )}

              <SailProfileWidget
                telemetry={telemetry}
                sailSizeId={customization.sailSizeId}
                onSelectSailSize={(id) =>
                  setCustomization((prev) => ({ ...prev, sailSizeId: id }))
                }
              />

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
                    released={false}
                    examLocked={false}
                    drawerOpen={false}
                    rightOffsetPx={14}
                    simplified
                    onSheetChange={(val) => {
                      if (simRef.current) {
                        simRef.current.assistSheet = false;
                        simRef.current.brakingToWind = false;
                        simRef.current.input.sheetTrim = val;
                      }
                    }}
                    onToggleAssist={() => {
                      if (simRef.current) {
                        simRef.current.assistSheet = !simRef.current.assistSheet;
                      }
                    }}
                    onToggleMouseTracking={() => {}}
                    onDumpSheet={() => {
                      if (simRef.current) {
                        simRef.current.assistSheet = false;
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
              onRefreshWeather={() => void loadLiveWeather(false)}
              onSelectSand={handleSelectSand}
              onToggleAutoSand={handleToggleAutoSand}
              onToggleTestBreeze={handleToggleTestBreeze}
              onImportPanorama={handleSetSpotPanorama}
              onUpdatePanorama={handleUpdateSpotPanorama}
              onClearPanorama={handleClearSpotPanorama}
              onClose={() => handleSelectPanel('play')}
            />
          )}

          {/* Yacht Customization Garage Panel (with live 360° 3D orbit) */}
          {activePanel === 'garage' && (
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
          )}
          {/* Unified Countdown, Milestone Flashes & Checkered-Flag Finish Screen (BOTH Mobile & PC!) */}
          {telemetry &&
            activePanel === 'play' &&
            (!mpRoom || telemetry.race.phase === 'running') && (
              <RaceChronoOverlay
                uiMode={uiMode}
                telemetry={telemetry}
                courseName={activeCoursePreset?.name ?? 'Parcours'}
                courseMarks={courseMarks}
                peakSpeedKmh={peakRaceSpeedKmh}
                isNewBest={isNewBestChrono}
                milestoneFlash={milestoneFlash}
                freeLapFinish={mpRoom ? null : freeLapFinish}
                onRestartChrono={() => handleStartChrono()}
                onStopChrono={handleStopChrono}
                onDismissFreeFinish={() => {
                  setFreeLapFinish(null);
                  freeLapStartMsRef.current = performance.now();
                  freeLapPeakKmhRef.current = 0;
                }}
                onStartChronoFromFree={() => {
                  setFreeLapFinish(null);
                  setChronoEnabled(true);
                  handleStartChrono(courseMode, chronoLaps);
                }}
                onOpenWelcome={handleOpenWelcome}
              />
            )}

          {/* Live Multiplayer Standings, Synchronized Countdown & Podium (PC + Mobile) */}
          {mpRoom && activePanel === 'play' && (
            <MultiplayerHud
              uiMode={uiMode}
              room={mpRoom}
              localPlayerId={mpLocalId}
              syncedNowMs={() => mpClientRef.current?.getSyncedNowMs() ?? Date.now()}
              onOpenLobby={() => setRaceLobbyOpen(true)}
              onStartRace={() => mpClientRef.current?.startRace(5)}
              onLeaveRoom={() => {
                mpClientRef.current?.leaveRoom();
                simRef.current?.stopRace();
              }}
            />
          )}
        </>
      )}

      {/* Multiplayer Race Lobby Modal (accessible from Welcome, PC TopBar, and Mobile HUD) */}
      {raceLobbyOpen && (
        <RaceLobbyModal
          pilotName={pilotName}
          initialJoinCode={initialInviteCode}
          room={mpRoom}
          localPlayerId={mpLocalId}
          connecting={mpConnecting}
          transport={mpTransport}
          error={mpError}
          onChangePilotName={setPilotName}
          onCreateRoom={handleCreateMultiplayerRoom}
          onJoinRoom={handleJoinMultiplayerRoom}
          onUpdateSettings={(partial) => mpClientRef.current?.updateSettings(partial)}
          onStartRace={() => mpClientRef.current?.startRace(5)}
          onReturnToLobby={() => mpClientRef.current?.returnToLobby()}
          onLeaveRoom={() => {
            mpClientRef.current?.leaveRoom();
            simRef.current?.stopRace();
          }}
          onClose={handleCloseRaceLobbyAndDrive}
        />
      )}
    </main>
  );
}

export default App;
