import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BeachMinimap } from './components/BeachMinimap';
import { GaragePanel } from './components/GaragePanel';
import { MobileHud } from './components/MobileHud';
import { PalonnierWidget } from './components/PalonnierWidget';
import { RaceChronoOverlay } from './components/RaceChronoOverlay';
import { SailProfileWidget } from './components/SailProfileWidget';
import { SheetRail } from './components/SheetRail';
import { SpotsModal } from './components/SpotsModal';
import { TelemetryHud } from './components/TelemetryHud';
import { type ActivePanel, TopBar } from './components/TopBar';
import { type QuickCourseMode, WelcomeOverlay } from './components/WelcomeOverlay';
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
import { LandYachtSimulation } from './sim/physics';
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
  const courseModeRef = useRef<QuickCourseMode>('banane');
  const activeMarkIdxRef = useRef<number>(1);
  const chronoRecordsRef = useRef<ChronoRecordsMap>(loadSavedChronoRecords());
  const peakRaceSpeedRef = useRef<number>(0);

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
  const [courseMode, setCourseMode] = useState<QuickCourseMode>('banane');
  const [chronoLaps, setChronoLaps] = useState<number>(2);
  const [chronoRecords, setChronoRecords] = useState<ChronoRecordsMap>(
    () => chronoRecordsRef.current,
  );
  const [peakRaceSpeedKmh, setPeakRaceSpeedKmh] = useState<number>(0);
  const [isNewBestChrono, setIsNewBestChrono] = useState<boolean>(false);
  const [activeMarkIdx, setActiveMarkIdx] = useState<number>(1);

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
  const [mobileAssistSheet, setMobileAssistSheet] = useState<boolean>(false);
  const [gyroStatus, setGyroStatus] = useState<GyroStatus>('idle');
  const [gyroSteerDisplay, setGyroSteerDisplay] = useState<number>(0);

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
    void gyroRef.current.start();
  }, []);

  const handleCalibrateGyro = useCallback(() => {
    gyroRef.current?.calibrateNeutral();
  }, []);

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
      onGatePassed: (_lapCompleted, raceFinished, record) => {
        const s = simRef.current;
        if (!s) return;
        const marks = s.getActiveCourseMarks();
        activeMarkIdxRef.current = s.race.nextMarkIndex;
        setActiveMarkIdx(s.race.nextMarkIndex);
        sceneRef.current?.syncCourseMarks(marks, s.race.nextMarkIndex);

        if (raceFinished && record) {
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
        // In non-chrono free buoy sailing, advance active buoy highlight automatically
        const mode = courseModeRef.current;
        if (mode !== 'free' && t.race.phase === 'idle' && !showWelcomeRef.current) {
          const marks = getMarksForCourseMode(mode);
          const idx = activeMarkIdxRef.current;
          const target = marks[idx];
          if (target && Math.hypot(t.x - target.x, t.z - target.z) <= target.radiusM + 4) {
            const nextIdx = (idx + 1) % marks.length;
            activeMarkIdxRef.current = nextIdx;
            setActiveMarkIdx(nextIdx);
            sceneRef.current?.syncCourseMarks(marks, nextIdx);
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
  }, []);

  const handleSelectCourseMode = useCallback((mode: QuickCourseMode) => {
    setCourseMode(mode);
    if (simRef.current && simRef.current.race.phase !== 'idle') {
      simRef.current.stopRace();
    }
  }, []);

  const handleStartSailing = useCallback(() => {
    const sim = simRef.current;
    if (sim) {
      sim.paused = false;
      if (uiModeRef.current === 'mobile') {
        sim.assistSheet = mobileAssistSheet;
        sim.stopRace();
        sim.resetForCurrentWind(true);
      } else if (courseModeRef.current !== 'free') {
        handleStartChrono(courseModeRef.current, chronoLaps);
      } else {
        sim.stopRace();
        sim.resetForCurrentWind(true);
      }
    }
    if (uiModeRef.current === 'mobile' && mobileControlModeRef.current !== 'touch') {
      handleActivateGyro();
    }
    setShowWelcome(false);
    setActivePanel('play');
    setCameraMode(uiModeRef.current === 'mobile' ? 'haute' : 'pilote');
  }, [chronoLaps, handleActivateGyro, handleStartChrono, mobileAssistSheet]);

  const handleOpenWelcome = useCallback(() => {
    const sim = simRef.current;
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

  const activeSpot = SPOT_BY_ID[activeSpotId];
  const activeWeather = weatherMap[activeSpotId];
  const courseMarks = getMarksForCourseMode(courseMode);
  const activeCoursePreset = COURSE_PRESETS.find((c) => c.id === courseMode);
  const bestCourseRecord =
    courseMode !== 'free' ? chronoRecords[`${courseMode}_${chronoLaps}`] ?? null : null;

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0b121e] select-none">
      {/* 100% Unobstructed 3D Beach & Land Yacht Viewport */}
      <div ref={viewportRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Virtual Regatta-Style Welcome Launch Screen over Live Orbiting 3D Yacht */}
      {showWelcome && (
        <WelcomeOverlay
          uiMode={uiMode}
          mobileControlMode={mobileControlMode}
          mobileAssistSheet={mobileAssistSheet}
          activeSpotId={activeSpotId}
          weatherMap={weatherMap}
          loadingWeather={loadingWeather}
          customization={customization}
          sandType={sandType}
          autoSandBySpot={autoSandBySpot}
          courseMode={courseMode}
          onChangeUiMode={setUiMode}
          onChangeMobileControlMode={setMobileControlMode}
          onToggleMobileAssistSheet={() => setMobileAssistSheet((v) => !v)}
          onSelectSpot={handleSelectSpot}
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

              {/* Lap Chrono HUD, Countdown, Buoy Pointer & Finish Summary */}
              {activePanel !== 'garage' && (
                <RaceChronoOverlay
                  telemetry={telemetry}
                  courseName={activeCoursePreset?.name ?? 'Parcours'}
                  courseMarks={courseMarks}
                  peakSpeedKmh={peakRaceSpeedKmh}
                  isNewBest={isNewBestChrono}
                  onRestartChrono={() => handleStartChrono()}
                  onStopChrono={handleStopChrono}
                />
              )}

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
        </>
      )}
    </main>
  );
}

export default App;
