import {
  BEACH_BOUNDS,
  CHASSIS_SPECS,
  computeOrangeZoneGeometry,
  COURSE_PRESETS,
  getSurfaceAt,
  SAIL_SIZE_PRESETS,
  SCHOOL_SAIL_PRESETS,
  STEER_FEEL_SPECS,
  TERRAIN_PRESETS,
  WATER_POOLS_BY_TERRAIN,
  WEATHER_SCENARIOS,
  YACHT_SPECS,
} from './catalog';
import type {
  AtmosphereKind,
  CourseMark,
  GhostSample,
  HazardAlertInfo,
  IsrrAlertInfo,
  PedestrianState,
  PointOfSail,
  PolarPoint,
  RaceRecord,
  RaceState,
  RigTuning,
  SailFlowState,
  SailSizeId,
  SandType,
  SchoolSailId,
  SimInput,
  SimTelemetry,
  StartProcedure,
  SteerFeel,
  TerrainId,
  WeatherScenarioId,
  WindConfig,
  YachtClassId,
} from './types';

const KTS_TO_MS = 0.514444;
const MS_TO_KTS = 1 / KTS_TO_MS;
const RAD_TO_DEG = 180 / Math.PI;
const DEG_TO_RAD = Math.PI / 180;
const AIR_DENSITY = 1.225;

function pointInPolygon2D(px: number, pz: number, poly: Array<{ x: number; z: number }>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const zi = poly[i].z;
    const xj = poly[j].x;
    const zj = poly[j].z;
    const intersect = zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function segmentsIntersect2D(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  dx: number,
  dz: number,
): boolean {
  const ccw = (p1x: number, p1z: number, p2x: number, p2z: number, p3x: number, p3z: number) =>
    (p3z - p1z) * (p2x - p1x) > (p2z - p1z) * (p3x - p1x);
  return (
    ccw(ax, az, cx, cz, dx, dz) !== ccw(bx, bz, cx, cz, dx, dz) &&
    ccw(ax, az, bx, bz, cx, cz) !== ccw(ax, az, bx, bz, dx, dz)
  );
}

function pointToSegmentDist2D(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): { dist: number; t: number } {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  if (lenSq < 1e-6) return { dist: Math.hypot(px - ax, pz - az), t: 0 };
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / lenSq));
  const cx = ax + abx * t;
  const cz = az + abz * t;
  return { dist: Math.hypot(px - cx, pz - cz), t };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function normalizeAngleRad(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

function getPointOfSail(absTwRelDeg: number): PointOfSail {
  if (absTwRelDeg < 28) return 'Vent debout';
  if (absTwRelDeg < 52) return 'Près serré';
  if (absTwRelDeg < 75) return 'Bon plein';
  if (absTwRelDeg < 108) return 'Travers';
  if (absTwRelDeg < 140) return 'Largue';
  if (absTwRelDeg < 165) return 'Grand largue';
  return 'Vent arrière';
}

export function getRealismLabel(level: number): 'Bridé' | 'Progressif' | 'Expert' {
  if (level <= 0.18) return 'Bridé';
  if (level >= 0.85) return 'Expert';
  return 'Progressif';
}

export interface LocalWindSample {
  speedKts: number;
  fromDeg: number;
  dirX: number;
  dirZ: number;
  deltaKts: number;
}

export interface WindScaleStop {
  kts: number;
  label: string;
  hex: string;
  r: number;
  g: number;
  b: number;
}

export const WIND_COLOR_STOPS: WindScaleStop[] = [
  { kts: 5, label: 'Molle', hex: '#d4f1ff', r: 212, g: 241, b: 255 },
  { kts: 10, label: 'Brise', hex: '#38bdf8', r: 56, g: 189, b: 248 },
  { kts: 15, label: 'Jolie', hex: '#22c55e', r: 34, g: 197, b: 94 },
  { kts: 20, label: 'Frais', hex: '#f59e0b', r: 245, g: 158, b: 11 },
  { kts: 26, label: 'Rafale', hex: '#ef4444', r: 239, g: 68, b: 68 },
];

export function getWindSpeedRgb(speedKts: number): { r: number; g: number; b: number } {
  const stops = WIND_COLOR_STOPS;
  if (speedKts <= stops[0].kts) {
    return { r: stops[0].r / 255, g: stops[0].g / 255, b: stops[0].b / 255 };
  }
  const last = stops[stops.length - 1];
  if (speedKts >= last.kts) {
    return { r: last.r / 255, g: last.g / 255, b: last.b / 255 };
  }
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (speedKts >= a.kts && speedKts <= b.kts) {
      const f = (speedKts - a.kts) / Math.max(0.001, b.kts - a.kts);
      return {
        r: (a.r + (b.r - a.r) * f) / 255,
        g: (a.g + (b.g - a.g) * f) / 255,
        b: (a.b + (b.b - a.b) * f) / 255,
      };
    }
  }
  return { r: 56 / 255, g: 189 / 255, b: 248 / 255 };
}

export function getWindSpeedHex(speedKts: number): string {
  const { r, g, b } = getWindSpeedRgb(speedKts);
  const toHex = (v: number) =>
    Math.round(clamp(v * 255, 0, 255))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function sampleWindFieldAt(
  x: number,
  z: number,
  timeSec: number,
  wind: WindConfig,
  terrainId: TerrainId = 'beach_baches',
  manualGustKts = 0,
): LocalWindSample {
  const baseFromRad = wind.fromDeg * DEG_TO_RAD;
  const uX = -Math.sin(baseFromRad);
  const uZ = Math.cos(baseFromRad);
  const cX = uZ;
  const cZ = -uX;

  // Coordinates along downwind & crosswind axes
  const sDown = x * uX + z * uZ;
  const sCross = x * cX + z * cZ;

  // Advecting gust corridors moving physically downwind across the beach
  const advectSpeedMs = Math.max(4.5, wind.speedKts * 0.42);
  const p = sDown - timeSec * advectSpeedMs;

  const band1 = Math.sin(p * 0.026 + Math.sin(sCross * 0.021) * 1.45);
  const band2 = Math.cos(sCross * 0.034 + p * 0.015 - timeSec * 0.14);
  const band3 = Math.sin(p * 0.048 - sCross * 0.024 + 0.7);
  const combinedWave = band1 * 0.54 + band2 * 0.31 + band3 * 0.15; // ~ [-1, 1]

  let shadowMul = 1.0;
  let duneShiftDeg = 0;
  if (terrainId !== 'karting') {
    const duneProx = clamp((x - 18) / 92, 0, 1);
    const seaClean = clamp((-x - 15) / 85, 0, 1);
    // Wind coming from land (+X, fromDeg around 90°) suffers strong dune wind-shadow (dévente)
    const offshoreFactor = Math.max(0, Math.sin(baseFromRad));
    const shadowStrength = wind.offshoreShadow ? 0.44 : 0.16 + offshoreFactor * 0.24;
    shadowMul = 1 - duneProx * shadowStrength + seaClean * 0.08;
    if (duneProx > 0.05 && (wind.offshoreShadow || offshoreFactor > 0.2)) {
      duneShiftDeg = Math.sin(z * 0.042 - timeSec * 0.9) * duneProx * 18;
    }
  }

  let spatialGustKts = 0;
  let shiftDeg = duneShiftDeg;
  if (wind.mode === 'risees') {
    const turb = clamp(wind.turbulence || 0.28, 0.12, 0.85);
    // Distinct gust corridors (+4..+11 kts) and lulls (-2..-5 kts)
    const swing = combinedWave >= 0 ? combinedWave * 1.25 : combinedWave * 0.72;
    spatialGustKts = swing * wind.speedKts * (0.28 + turb * 0.48);
    shiftDeg +=
      Math.sin(p * 0.019 + sCross * 0.012) * (wind.dirShiftDeg * 0.75) +
      Math.cos(timeSec * 0.48 + sCross * 0.02) * (wind.dirShiftDeg * 0.25);
  } else {
    // Even in 'Régulier' mode, subtle coastal breeze veins (+/-10%) remain readable
    spatialGustKts = combinedWave * wind.speedKts * 0.11;
    shiftDeg += Math.sin(p * 0.016) * 2.5;
  }

  const speedKts = clamp(wind.speedKts * shadowMul + spatialGustKts + manualGustKts, 4, 42);
  const fromDeg = (wind.fromDeg + shiftDeg + 360) % 360;
  const fromRad = fromDeg * DEG_TO_RAD;

  return {
    speedKts,
    fromDeg,
    dirX: -Math.sin(fromRad),
    dirZ: Math.cos(fromRad),
    deltaKts: speedKts - wind.speedKts,
  };
}

function getAeroProfile(yachtId: YachtClassId): {
  aspectRatio: number;
  hullCdA: number;
  maxSpeedBeachMs: number;
  maxSpeedKartingMs: number;
} {
  switch (yachtId) {
    case 'cvbm_ecole':
      return { aspectRatio: 3.35, hullCdA: 0.56, maxSpeedBeachMs: 24.5, maxSpeedKartingMs: 27.0 };
    case 'cvbm_perf':
      return { aspectRatio: 3.7, hullCdA: 0.50, maxSpeedBeachMs: 26.5, maxSpeedKartingMs: 29.0 };
    case 'cvbm_proto':
      return { aspectRatio: 4.15, hullCdA: 0.44, maxSpeedBeachMs: 29.0, maxSpeedKartingMs: 32.0 };
    case 'cvbm_f50':
      return { aspectRatio: 4.8, hullCdA: 0.38, maxSpeedBeachMs: 32.5, maxSpeedKartingMs: 35.0 };
  }
}

export function computeSpeedPolar(
  yachtId: YachtClassId,
  tuning: RigTuning,
  windKts: number,
  terrainId: TerrainId = 'beach_baches',
): PolarPoint[] {
  const spec = YACHT_SPECS[yachtId];
  const aero = getAeroProfile(yachtId);
  const chassis = CHASSIS_SPECS[tuning.chassis];
  const twMs = windKts * KTS_TO_MS;
  const totalMass = spec.massKg + tuning.pilotMassKg + tuning.ballastKg;
  const terrainRollMul = terrainId === 'karting' ? 0.68 : terrainId === 'beach_smooth' ? 0.92 : 1.0;
  const pressureMul = 1 + Math.abs(tuning.tirePressureBar - 1.6) * 0.14;
  const rollingDragN =
    totalMass * 9.81 * spec.rollingResistance * terrainRollMul * pressureMul;
  const rakeBoost = 1 + (tuning.mastRakeDeg - 6) * 0.008;
  const outhaulLiftMul = 1.06 - tuning.outHaulTension * 0.12;
  const outhaulDragMul = 1.08 - tuning.outHaulTension * 0.16;
  const halfTrackM =
    spec.axleWidthM * 0.5 * (0.9 + tuning.axleStiffness * 0.1) * chassis.stiffnessMul;
  const ceHeightM = spec.mastHeightM * 0.48;
  const rightingBaseNm = totalMass * 9.81 * halfTrackM * 0.56;
  const maxCapMs = terrainId === 'karting' ? aero.maxSpeedKartingMs : aero.maxSpeedBeachMs;

  const points: PolarPoint[] = [];
  for (let twaDeg = 0; twaDeg <= 180; twaDeg += 10) {
    if (twaDeg < 26) {
      points.push({ twaDeg, speedKmh: 0, speedKts: 0, heelDeg: 0 });
      continue;
    }

    const twaRad = twaDeg * DEG_TO_RAD;
    let v = twMs * 0.8;
    let steadyHeelDeg = 0;

    for (let iter = 0; iter < 20; iter++) {
      const awFwd = twMs * Math.cos(twaRad) + v;
      const awSide = twMs * Math.sin(twaRad);
      const awMs = Math.hypot(awFwd, awSide);
      const awRelRad = Math.atan2(awSide, awFwd);

      const optCl = 1.24 * spec.liftFactor * outhaulLiftMul;
      const inducedCd = (optCl * optCl) / (Math.PI * aero.aspectRatio);
      const optCd = (spec.dragFactor + 0.055) * outhaulDragMul + inducedCd;
      const q = 0.5 * AIR_DENSITY * awMs * awMs * tuning.sailAreaM2 * rakeBoost;

      const liftN = q * optCl;
      const dragN = q * optCd;

      const sinAw = Math.sin(awRelRad);
      const cosAw = Math.cos(awRelRad);
      const driveN = Math.max(0, liftN * sinAw - dragN * cosAw);
      const latN = liftN * cosAw + dragN * sinAw;

      const aeroTorque = latN * ceHeightM;
      const heelRatio = clamp((aeroTorque - rightingBaseNm) / (rightingBaseNm * 1.4), 0, 0.72);
      steadyHeelDeg = heelRatio * 42;
      const effDrive = driveN * Math.cos(steadyHeelDeg * DEG_TO_RAD);

      const net = Math.max(0, effDrive - rollingDragN);
      const vNext = Math.sqrt(net / (0.5 * AIR_DENSITY * aero.hullCdA));
      v = v * 0.55 + clamp(vNext, 0, maxCapMs) * 0.45;
    }

    points.push({
      twaDeg,
      speedKmh: v * 3.6,
      speedKts: v * MS_TO_KTS,
      heelDeg: steadyHeelDeg,
    });
  }

  return points;
}

export interface MarkHitState {
  dirX: number;
  dirZ: number;
  strength: number;
  timeSec: number;
}

/**
 * Geometric buoy rounding & start-line crossing validator.
 * Prevents premature validation 20m before the buoy: the yacht must actually reach the
 * buoy's apex zone and round past the far side (or carve >= 66° around it) before advancing.
 */
export class MarkRoundingTracker {
  private targetMarkId: string | null = null;
  private enteredZone = false;
  private passedApexPlane = false;
  private lastAngleRad: number | null = null;
  private cumulativeSweepRad = 0;
  private lastX: number | null = null;
  private lastZ: number | null = null;

  public reset(): void {
    this.targetMarkId = null;
    this.enteredZone = false;
    this.passedApexPlane = false;
    this.lastAngleRad = null;
    this.cumulativeSweepRad = 0;
    this.lastX = null;
    this.lastZ = null;
  }

  public update(marks: CourseMark[], targetIndex: number, x: number, z: number): boolean {
    const target = marks[targetIndex];
    if (!target) return false;

    if (this.targetMarkId !== target.id) {
      this.targetMarkId = target.id;
      this.enteredZone = false;
      this.passedApexPlane = false;
      this.lastAngleRad = null;
      this.cumulativeSweepRad = 0;
      this.lastX = x;
      this.lastZ = z;
      return false;
    }

    const prevX = this.lastX ?? x;
    const prevZ = this.lastZ ?? z;
    this.lastX = x;
    this.lastZ = z;

    if (target.kind === 'start') {
      const withinGateWidth = Math.abs(x - target.x) <= 13.8;
      const crossedZ =
        (prevZ - target.z) * (z - target.z) <= 0 &&
        Math.abs(prevZ - target.z) < 28 &&
        Math.abs(z - target.z) < 28;
      const onLineBand = Math.abs(z - target.z) <= 3.2 && Math.abs(x - target.x) <= 13.0;
      if (withinGateWidth && (crossedZ || onLineBand)) {
        this.reset();
        return true;
      }
      return false;
    }

    // Rounding buoy / plot: compute approach leg direction from previous mark -> target mark
    const prevIdx = (targetIndex - 1 + marks.length) % marks.length;
    const prevMark = marks[prevIdx];
    let legX = 0;
    let legZ = -1;
    if (prevMark && prevMark.id !== target.id) {
      const lx = target.x - prevMark.x;
      const lz = target.z - prevMark.z;
      const lLen = Math.hypot(lx, lz);
      if (lLen > 1) {
        legX = lx / lLen;
        legZ = lz / lLen;
      }
    }

    const dx = x - target.x;
    const dz = z - target.z;
    const dist = Math.hypot(dx, dz);
    const zoneR = clamp(target.radiusM, 9.0, 14.0);
    const alongLeg = dx * legX + dz * legZ; // < 0: before buoy, >= 0: level with or past far side

    if (dist <= zoneR) {
      this.enteredZone = true;
    } else if (dist > zoneR + 18) {
      this.enteredZone = false;
      this.passedApexPlane = false;
      this.lastAngleRad = null;
      this.cumulativeSweepRad = 0;
      return false;
    }

    if (this.enteredZone && dist <= zoneR + 6.5) {
      const angle = Math.atan2(dz, dx);
      if (this.lastAngleRad !== null) {
        this.cumulativeSweepRad += normalizeAngleRad(angle - this.lastAngleRad);
      }
      this.lastAngleRad = angle;

      if (alongLeg >= -1.0) {
        this.passedApexPlane = true;
      }

      const roundedCleanly =
        (this.passedApexPlane && (Math.abs(this.cumulativeSweepRad) >= 1.15 || alongLeg >= 2.2)) ||
        Math.abs(this.cumulativeSweepRad) >= 2.15;

      if (roundedCleanly) {
        this.reset();
        return true;
      }
    }

    return false;
  }
}

export interface PhysicsCallbacks {
  onGatePassed?: (lapCompleted: boolean, raceFinished: boolean, record?: RaceRecord) => void;
  onBuoyHit?: (markLabel: string) => void;
}

export class LandYachtSimulation {
  public yachtId: YachtClassId = 'cvbm_ecole';
  public terrainId: TerrainId = 'beach_smooth';
  public sandType: SandType = 'lisse';

  public tuning: RigTuning = {
    chassis: '20PEM',
    schoolSailId: '4.2_blue',
    sailSizeId: '4.5',
    sailAreaM2: SAIL_SIZE_PRESETS['4.5'].areaM2,
    mastRakeDeg: 11.5,
    mastFootOffsetCm: 0,
    outHaulTension: 0.5,
    boomSheetPoint: 0.5,
    tirePressureBar: 1.5,
    pilotMassKg: 74,
    ballastKg: 0,
    axleStiffness: 1.0,
    hullColor: '#0284c7',
    sailPrimaryColor: '#f8fafc',
    sailAccentColor: '#dc2626',
    seatColor: '#0f172a',
    pilotSailNumber: 'FRA 44',
  };

  public wind: WindConfig = { ...WEATHER_SCENARIOS.sea_breeze.config, speedKts: 14, mode: 'risees' };

  public input: SimInput = {
    steer: 0,
    sheetTrim: 0.58,
  };

  public realismLevel = 0.45;
  public steerFeel: SteerFeel = 'fin';
  public assistSheet = false;
  public brakingToWind = false;
  public noviceUpwindBrakeAssist = false;
  public paused = false;
  public timeScale = 1.0;

  public pedestrian: PedestrianState = {
    active: false,
    x: 18,
    z: 75,
    yawRad: -Math.PI * 0.5,
    studentAutoDrive: false,
  };
  private studentWaypoints: Array<{ x: number; z: number }> = [
    { x: 4, z: -80 },
    { x: 10, z: 115 },
  ];
  private studentWaypointIdx = 0;

  public customRaceMarks: CourseMark[] | null = null;

  // Spatial kinematics
  public x = 0;
  public z = 110;
  public headingRad = 0;
  public yawRateRadS = 0;
  public speedMs = 4.0;
  public lastAccelMs2 = 0;
  public slipAngleDeg = 0;
  public steerRad = 0;
  public wheelSpinRad = 0;
  public heelRad = 0;
  public heelVelRadS = 0;
  public pitchRad = 0;
  public pitchVelRadS = 0;
  public suspensionY = 0;
  public suspensionVelY = 0;
  public surfaceRollRad = 0;
  public distanceTraveledM = 0;
  public axleFlexDeg = 0;
  public loadFrontKg = 34;
  public loadLeftKg = 44;
  public loadRightKg = 44;
  public mastBendRatio = 0.25;
  public sheetTensionN = 0;
  public boomAngleRad = 0.45;
  public boomVelRadS = 0;
  public sailCamber = 0.45;
  public capsized = false;
  public timeSec = 0;

  public manualGustKts = 0;
  public currentWindKts = 15;
  public currentWindFromDeg = 270;

  public race: RaceState = {
    phase: 'idle',
    courseId: COURSE_PRESETS[0].id,
    procedure: 'quick',
    countdownSec: 0,
    elapsedSec: 0,
    currentLap: 1,
    totalLaps: COURSE_PRESETS[0].laps,
    nextMarkIndex: 1,
    lastLapSec: null,
    bestTimeSec: null,
    ghostEnabled: true,
    examMode: false,
    ocsFlag: false,
    penaltySec: 0,
    examCapsizeCount: 0,
    examWaterPenaltyCount: 0,
  };

  private lapStartSec = 0;
  private recordingGhost: GhostSample[] = [];
  private ghostRecordTimer = 0;
  private activeGhost: GhostSample[] = [];
  private callbacks: PhysicsCallbacks;
  private inWaterPreviously = false;
  private physicsAccumSec = 0;
  private sailSideSign = 1;
  private roundingTracker = new MarkRoundingTracker();
  public activeObstacleMarks: CourseMark[] = [];
  public markHits: Map<string, MarkHitState> = new Map();

  // ISRR-2019 Art. 2.8 & 3.7 Orange-Zone Live Referee state
  private prevXForIsrr = 0;
  private prevZForIsrr = 110;
  private inOrangeZoneMarkId: string | null = null;
  private isrrAlert: IsrrAlertInfo | null = null;
  private isrrImpassableCooldownUntil = 0;
  private isrrPriorityCooldownUntil = 0;
  private playerZoneEntryTime: Map<string, number> = new Map();
  private rivalZoneEntryTime: Map<string, number> = new Map();
  private orangeZoneRivals: Array<{ id: string; name: string; x: number; z: number; speedMs: number }> = [];

  public lastDriveForceN = 0;
  public lastLateralForceN = 0;
  public lastLiftForceN = 0;
  public lastDragForceN = 0;
  public lastHeelingMomentNm = 0;
  public lastRightingMomentNm = 0;
  public lastApparentWindKts = 15;
  public lastApparentWindRelDeg = -90;
  public lastTrueWindRelDeg = 90;
  public lastAoaDeg = 16;
  public lastSailFlow: SailFlowState = 'optimal';
  public lastSailEfficiency = 0;
  public lastLuffing = false;
  public lastPointOfSail: PointOfSail = 'Travers';
  public lastSurface = getSurfaceAt(0, 110, 'beach_baches');

  constructor(callbacks: PhysicsCallbacks = {}) {
    this.callbacks = callbacks;
    this.resetPosition(0, 110, 0, true);
  }

  public setYachtClass(id: YachtClassId): void {
    this.yachtId = id;
    const activeSail = SAIL_SIZE_PRESETS[this.tuning.sailSizeId];
    if (activeSail) {
      this.tuning = {
        ...this.tuning,
        sailAreaM2: activeSail.areaM2,
      };
    }
  }

  public setSchoolSail(id: SchoolSailId): void {
    const sail = SCHOOL_SAIL_PRESETS[id];
    this.yachtId = 'cvbm_ecole';
    this.tuning = {
      ...this.tuning,
      schoolSailId: id,
      sailAreaM2: sail.areaM2,
      mastRakeDeg: sail.mastRakeDeg,
      mastFootOffsetCm: sail.mastFootOffsetCm,
    };
  }

  public setSailSize(id: SailSizeId): void {
    const sail = SAIL_SIZE_PRESETS[id];
    this.tuning = {
      ...this.tuning,
      sailSizeId: id,
      sailAreaM2: sail.areaM2,
    };
  }

  public setSandType(sand: SandType): void {
    this.sandType = sand;
  }

  public applyLiveSpotWind(
    windKts: number,
    windFromDeg: number,
    gustsKts: number,
    atmosphere: AtmosphereKind,
  ): void {
    const gustSpread = Math.max(2, gustsKts - windKts);
    const turbulence = clamp(0.28 + gustSpread * 0.036, 0.28, 0.65);
    this.wind = {
      ...this.wind,
      speedKts: clamp(windKts, 2, 38),
      fromDeg: ((windFromDeg % 360) + 360) % 360,
      mode: 'risees',
      turbulence,
      dirShiftDeg: Math.round(clamp(7 + gustSpread * 1.15, 7, 22)),
      offshoreShadow: windFromDeg > 35 && windFromDeg < 145,
      atmosphere,
    };
  }

  public setTerrain(id: TerrainId): void {
    this.terrainId = id;
    const preset = TERRAIN_PRESETS[id];
    this.resetPosition(
      preset.defaultSpawn.x,
      preset.defaultSpawn.z,
      preset.defaultSpawn.headingRad,
      true,
    );
  }

  public setWeatherScenario(id: WeatherScenarioId): void {
    this.wind = { ...WEATHER_SCENARIOS[id].config };
  }

  public setStudentWaypoints(marks: CourseMark[]): void {
    if (marks.length >= 2) {
      this.studentWaypoints = marks.map((m) => ({ x: m.x, z: m.z }));
      this.studentWaypointIdx = 0;
    } else {
      this.studentWaypoints = [
        { x: 4, z: -80 },
        { x: 10, z: 115 },
      ];
      this.studentWaypointIdx = 0;
    }
  }

  public customGhostTimeSec: number | null = null;

  public setActiveGhost(samples: GhostSample[], bestTimeSec: number | null): void {
    this.activeGhost = samples;
    this.race.bestTimeSec = bestTimeSec;
  }

  public triggerGust(extraKts = 13): void {
    this.manualGustKts = Math.min(22, this.manualGustKts + extraKts);
  }

  public pushStart(): void {
    if (this.capsized) this.rightYacht();
    this.brakingToWind = false;
    if (this.speedMs < 4.0) {
      this.speedMs = 4.6;
    }
    if (this.lastTrueWindRelDeg < 45) {
      const fromRad = this.currentWindFromDeg * DEG_TO_RAD;
      const candRight = normalizeAngleRad(fromRad + 70 * DEG_TO_RAD);
      const candLeft = normalizeAngleRad(fromRad - 70 * DEG_TO_RAD);
      // Prefer heading away from the sea edge if close to water, otherwise along the beach (-Z / North)
      const seaWeight = this.x < -12 ? 2.4 : 0.7;
      const score = (h: number) => Math.cos(h) * 1.2 + Math.sin(h) * seaWeight;
      this.headingRad = score(candRight) >= score(candLeft) ? candRight : candLeft;
      if (this.input.sheetTrim > 0.44) {
        this.input.sheetTrim = 0.32;
      }
    }
  }

  public getIdealSpawnHeadingRad(): number {
    // Pick a clean beam reach (Travers, ~90° off true wind) heading generally along the beach
    const fromRad = this.wind.fromDeg * DEG_TO_RAD;
    const candA = normalizeAngleRad(fromRad + Math.PI * 0.5);
    const candB = normalizeAngleRad(fromRad - Math.PI * 0.5);
    // Prefer the candidate that heads roughly North (-Z, cos > 0) and away from the sea (-X)
    const score = (h: number) => Math.cos(h) * 1.4 + Math.sin(h) * 0.6;
    return score(candA) >= score(candB) ? candA : candB;
  }

  public resetForCurrentWind(rollingStart = true): void {
    const heading = this.getIdealSpawnHeadingRad();
    this.resetPosition(0, 100, heading, rollingStart);
  }

  public rightYacht(): void {
    this.capsized = false;
    this.brakingToWind = false;
    this.heelRad = 0;
    this.heelVelRadS = 0;
    this.pitchRad = 0;
    this.pitchVelRadS = 0;
    this.yawRateRadS = 0;
    this.steerRad = 0;
    this.slipAngleDeg = 0;
    this.speedMs = Math.max(0, Math.min(this.speedMs, 1.8));
    this.input.steer = 0;
    this.input.sheetTrim = 0.25;
    if (this.terrainId !== 'karting') {
      if (this.x < BEACH_BOUNDS.seaEdgeX + 6) {
        this.x = BEACH_BOUNDS.seaEdgeX + 18;
        if (Math.sin(this.headingRad) < 0) {
          this.headingRad = 0;
        }
      } else if (this.x > BEACH_BOUNDS.duneEdgeX - 4) {
        this.x = BEACH_BOUNDS.duneEdgeX - 18;
        if (Math.sin(this.headingRad) > 0) {
          this.headingRad = 0;
        }
      }
    }
  }

  public resetPosition(x = 0, z = 110, headingRad = 0, rollingStart = false): void {
    this.x = x;
    this.z = z;
    this.headingRad = headingRad;
    this.yawRateRadS = 0;
    this.speedMs = rollingStart ? 4.4 : 0;
    this.lastAccelMs2 = 0;
    this.slipAngleDeg = 0;
    this.steerRad = 0;
    this.heelRad = 0;
    this.heelVelRadS = 0;
    this.pitchRad = 0;
    this.pitchVelRadS = 0;
    this.suspensionY = 0;
    this.suspensionVelY = 0;
    this.surfaceRollRad = 0;
    const spawnWindFromRad = this.wind.fromDeg * DEG_TO_RAD;
    const spawnRelWind = normalizeAngleRad(spawnWindFromRad - headingRad);
    this.sailSideSign = spawnRelWind >= 0 ? -1 : 1;
    this.boomAngleRad = this.sailSideSign * 0.42;
    this.boomVelRadS = 0;
    this.roundingTracker.reset();
    this.axleFlexDeg = 0;
    this.capsized = false;
    this.brakingToWind = false;
    this.manualGustKts = 0;
    this.input.steer = 0;
    this.input.sheetTrim = 0.55;
    this.inWaterPreviously = false;
    this.prevXForIsrr = x;
    this.prevZForIsrr = z;
    this.inOrangeZoneMarkId = null;
    this.playerZoneEntryTime.clear();
  }

  public setObstacleMarks(marks: CourseMark[]): void {
    this.activeObstacleMarks = marks;
    this.inOrangeZoneMarkId = null;
    this.playerZoneEntryTime.clear();
    this.rivalZoneEntryTime.clear();
  }

  public updateOrangeZoneRivals(
    rivals: Array<{ id: string; name: string; x: number; z: number; speedMs: number }>,
  ): void {
    this.orangeZoneRivals = rivals;
  }

  public startRace(
    courseId: string,
    examMode = false,
    procedure: StartProcedure = this.race.procedure,
    lapsOverride?: number,
    countdownOverrideSec?: number,
    startPoseOverride?: { x: number; z: number; headingRad: number },
  ): void {
    const preset = COURSE_PRESETS.find((c) => c.id === courseId) ?? COURSE_PRESETS[0];
    const isRolling = procedure === 'training_10_15' && !examMode;
    const spawnX = startPoseOverride ? startPoseOverride.x : preset.spawn.x;
    const spawnZ = startPoseOverride
      ? startPoseOverride.z
      : preset.spawn.z + (isRolling ? 28 : 0);
    const spawnHeading = startPoseOverride
      ? startPoseOverride.headingRad
      : preset.spawn.headingRad;
    this.resetPosition(spawnX, spawnZ, spawnHeading, isRolling && !startPoseOverride);
    if (examMode) {
      this.assistSheet = false;
    }
    const targetLaps = examMode ? 1 : (lapsOverride ?? preset.laps);
    const countdownSec = countdownOverrideSec ?? (isRolling ? 12.0 : 3.0);
    const immediateStart = countdownSec <= 0;
    this.race = {
      ...this.race,
      phase: immediateStart ? 'running' : 'countdown',
      courseId: preset.id,
      procedure,
      countdownSec: Math.max(0, countdownSec),
      elapsedSec: 0,
      currentLap: 1,
      totalLaps: targetLaps,
      nextMarkIndex: 1,
      lastLapSec: null,
      examMode,
      ocsFlag: false,
      penaltySec: 0,
      examCapsizeCount: 0,
      examWaterPenaltyCount: 0,
    };
    this.lapStartSec = 0;
    this.roundingTracker.reset();
    this.inOrangeZoneMarkId = null;
    this.isrrAlert = null;
    this.isrrImpassableCooldownUntil = 0;
    this.isrrPriorityCooldownUntil = 0;
    this.playerZoneEntryTime.clear();
    this.rivalZoneEntryTime.clear();
    this.recordingGhost = [];
    this.ghostRecordTimer = 0;
  }

  public stopRace(): void {
    this.race = {
      ...this.race,
      phase: 'idle',
      countdownSec: 0,
      elapsedSec: 0,
      ocsFlag: false,
      penaltySec: 0,
    };
  }

  public getActiveCourseMarks(): CourseMark[] {
    if (this.customRaceMarks && this.customRaceMarks.length >= 2) {
      return this.customRaceMarks;
    }
    const preset = COURSE_PRESETS.find((c) => c.id === this.race.courseId) ?? COURSE_PRESETS[0];
    return preset.marks;
  }

  public getGhostSampleAt(t: number): GhostSample | null {
    if (!this.race.ghostEnabled || this.race.examMode || this.activeGhost.length < 2) return null;
    if (
      this.customGhostTimeSec === null &&
      this.race.phase !== 'running' &&
      this.race.phase !== 'finished'
    ) {
      return null;
    }

    const list = this.activeGhost;
    if (t <= list[0].t) return list[0];
    if (t >= list[list.length - 1].t) return list[list.length - 1];

    let lo = 0;
    let hi = list.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (list[mid].t <= t) lo = mid;
      else hi = mid;
    }

    const a = list[lo];
    const b = list[hi];
    const span = Math.max(0.0001, b.t - a.t);
    const f = clamp((t - a.t) / span, 0, 1);
    const dh = normalizeAngleRad(b.headingRad - a.headingRad);

    return {
      t,
      x: a.x + (b.x - a.x) * f,
      z: a.z + (b.z - a.z) * f,
      headingRad: a.headingRad + dh * f,
      heelRad: a.heelRad + (b.heelRad - a.heelRad) * f,
      boomAngleRad: a.boomAngleRad + (b.boomAngleRad - a.boomAngleRad) * f,
    };
  }

  public step(rawDt: number): void {
    const clampedRaw = clamp(rawDt, 0.001, 0.05);
    if (this.paused && this.race.phase === 'idle') {
      this.timeSec += clampedRaw;
      const ambient = sampleWindFieldAt(this.x, this.z, this.timeSec, this.wind, this.terrainId, 0);
      this.currentWindKts = ambient.speedKts;
      this.currentWindFromDeg = ambient.fromDeg;
      return;
    }

    const scale = this.race.phase === 'running' ? 1.0 : clamp(this.timeScale, 0.25, 1.0);
    const totalDt = clampedRaw * scale;

    // Fixed 120 Hz sub-stepping guarantees silky-smooth, deterministic springs, heel & steering at any FPS
    const FIXED_DT = 1 / 120;
    this.physicsAccumSec = Math.min(this.physicsAccumSec + totalDt, 0.06);
    let steps = 0;
    while (this.physicsAccumSec >= FIXED_DT && steps < 8) {
      this.stepFixed(FIXED_DT);
      this.physicsAccumSec -= FIXED_DT;
      steps++;
    }
    if (steps === 0 && totalDt > 0) {
      this.stepFixed(totalDt);
      this.physicsAccumSec = 0;
    }
  }

  private stepFixed(dt: number): void {
    this.timeSec += dt;

    if (this.manualGustKts > 0.01) {
      this.manualGustKts = Math.max(0, this.manualGustKts - dt * 1.9);
    }

    const isStandingCountdown =
      this.race.phase === 'countdown' &&
      (this.race.procedure === 'quick' || this.race.examMode);

    if (this.race.phase === 'countdown') {
      this.race.countdownSec -= dt;
      if (!isStandingCountdown) {
        const startMark = this.getActiveCourseMarks()[0];
        if (startMark && this.z < startMark.z - 2) {
          this.race.ocsFlag = true;
        }
      }
      if (this.race.countdownSec <= 0) {
        this.race.countdownSec = 0;
        this.race.phase = 'running';
        if (isStandingCountdown) {
          this.speedMs = 2.8;
        }
        this.race.elapsedSec = this.race.ocsFlag ? 5.0 : 0;
        this.lapStartSec = 0;
        this.callbacks.onGatePassed?.(false, false);
      }
    } else if (this.race.phase === 'running') {
      this.race.elapsedSec += dt;
    }

    if (this.pedestrian.active && this.pedestrian.studentAutoDrive && !this.capsized) {
      const wp = this.studentWaypoints[this.studentWaypointIdx] ?? { x: 4, z: -80 };
      const dx = wp.x - this.x;
      const dz = wp.z - this.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 18) {
        this.studentWaypointIdx = (this.studentWaypointIdx + 1) % this.studentWaypoints.length;
      }
      const desiredHeading = Math.atan2(dx, -dz);
      const err = normalizeAngleRad(desiredHeading - this.headingRad);
      this.input.steer = clamp(err * 1.4, -0.85, 0.85);
      this.assistSheet = true;
      if (this.speedMs < 2.5) this.speedMs = 3.2;
    }

    const spec = YACHT_SPECS[this.yachtId];
    const aero = getAeroProfile(this.yachtId);
    const chassis = CHASSIS_SPECS[this.tuning.chassis];
    const assist = 1 - clamp(this.realismLevel, 0, 1);

    // 1. Live Spatial True Wind (matches 3D wind currents & gust corridors at exact (x, z))
    const localWind = sampleWindFieldAt(
      this.x,
      this.z,
      this.timeSec,
      this.wind,
      this.terrainId,
      this.manualGustKts,
    );
    this.currentWindKts = localWind.speedKts;
    this.currentWindFromDeg = localWind.fromDeg;

    const twSpeedMs = this.currentWindKts * KTS_TO_MS;
    const fromRad = this.currentWindFromDeg * DEG_TO_RAD;
    const twX = localWind.dirX * twSpeedMs;
    const twZ = localWind.dirZ * twSpeedMs;

    const fwdX = Math.sin(this.headingRad);
    const fwdZ = -Math.cos(this.headingRad);
    const rightX = Math.cos(this.headingRad);
    const rightZ = Math.sin(this.headingRad);

    if (this.brakingToWind && !this.capsized && !isStandingCountdown) {
      this.input.sheetTrim = Math.max(0, this.input.sheetTrim - dt * 2.5);
      const errToWind = normalizeAngleRad(fromRad - this.headingRad);
      if (Math.abs(errToWind) > 0.06 && this.speedMs > 0.4) {
        this.input.steer = clamp(errToWind * 1.8, -0.95, 0.95);
      } else {
        this.input.steer *= 0.8;
      }
      if (this.speedMs < 0.35) {
        this.speedMs = 0;
        this.brakingToWind = false;
        this.input.steer = 0;
      }
    }

    const vx = fwdX * this.speedMs;
    const vz = fwdZ * this.speedMs;

    // 2. Apparent Wind
    const awX = twX - vx;
    const awZ = twZ - vz;
    const awSpeedMs = Math.hypot(awX, awZ);
    this.lastApparentWindKts = awSpeedMs * MS_TO_KTS;

    const fromAwX = -awX;
    const fromAwZ = -awZ;
    const awFwd = fromAwX * fwdX + fromAwZ * fwdZ;
    const awRight = fromAwX * rightX + fromAwZ * rightZ;
    const awRelRad = Math.atan2(awRight, awFwd);
    this.lastApparentWindRelDeg = awRelRad * RAD_TO_DEG;

    const fromTwX = -twX;
    const fromTwZ = -twZ;
    const twFwd = fromTwX * fwdX + fromTwZ * fwdZ;
    const twRight = fromTwX * rightX + fromTwZ * rightZ;
    const twRelDeg = Math.abs(Math.atan2(twRight, twFwd) * RAD_TO_DEG);
    this.lastTrueWindRelDeg = twRelDeg;
    this.lastPointOfSail = getPointOfSail(twRelDeg);

    // 3. Assisted Sheet Trim & Mechanical Mast Bend
    const absAwRel = Math.abs(awRelRad);
    if (this.assistSheet && !this.brakingToWind) {
      const idealBoomDeg = clamp(absAwRel * RAD_TO_DEG - 17, 6, 80);
      const idealSheet = clamp((82 - idealBoomDeg) / 76, 0.12, 0.96);
      const heelEase = clamp((Math.abs(this.heelRad) * RAD_TO_DEG - 16) / 16, 0, 0.45);
      const targetSheet = clamp(idealSheet - heelEase, 0.1, 0.96);
      this.input.sheetTrim += (targetSheet - this.input.sheetTrim) * (1 - Math.exp(-5.5 * dt));
    }

    const effectiveSheet = clamp(this.input.sheetTrim, 0, 1);
    // Sheet 0% -> boom free to 82°, Sheet 100% -> boom pulled to 6° centerline
    const maxBoomAngleRad = (82 - effectiveSheet * 76) * DEG_TO_RAD;

    // Natural hysteresis near dead head-to-wind (<6°) & dead downwind (>173°) so the sail
    // never twitches or teleports abruptly across a buoy gybe/tack!
    if (absAwRel >= 6 * DEG_TO_RAD && absAwRel <= 173 * DEG_TO_RAD) {
      this.sailSideSign = awRelRad >= 0 ? -1 : 1;
    }
    const windSideSign = this.sailSideSign;

    const freeBoomMag = clamp(absAwRel, 0.03, 82 * DEG_TO_RAD);
    const targetBoomMag = Math.min(freeBoomMag, maxBoomAngleRad);
    const targetBoomAngle = windSideSign * targetBoomMag;

    // Second-order damped boom momentum (realistic aerodynamic swing during tacks & gybes)
    const boomErr = targetBoomAngle - this.boomAngleRad;
    const boomStiffness = 34 + Math.min(44, awSpeedMs * 2.9);
    const boomDamping = 9.8;
    const prevBoomVel = this.boomVelRadS;
    this.boomVelRadS += (boomErr * boomStiffness - this.boomVelRadS * boomDamping) * dt;
    this.boomAngleRad = clamp(
      this.boomAngleRad + this.boomVelRadS * dt,
      -84 * DEG_TO_RAD,
      84 * DEG_TO_RAD,
    );

    // Authentic gybe clew-catch impulse: if the boom whips across and hits a tight mainsheet,
    // the sheet catches the clew and kicks a subtle physical roll pulse into the yacht!
    if (
      !this.capsized &&
      !isStandingCountdown &&
      Math.abs(this.boomAngleRad) >= maxBoomAngleRad - 0.03 &&
      Math.sign(prevBoomVel) === Math.sign(this.boomAngleRad) &&
      Math.abs(prevBoomVel) > 1.9
    ) {
      this.boomVelRadS *= 0.25;
      const catchShock =
        Math.sign(this.boomAngleRad) *
        clamp((Math.abs(prevBoomVel) - 1.9) * 0.14, 0, 0.6) *
        (0.18 + effectiveSheet * 0.92);
      this.heelVelRadS += catchShock;
    }

    // Mechanical mast bend from tight sheeting + aerodynamic pressure
    const sheetBlockFactor = Math.max(0, (effectiveSheet - 0.55) / 0.45);
    const targetMastBend = clamp(0.16 + sheetBlockFactor * 0.55 + (awSpeedMs / 26) * 0.24, 0.14, 1.0);
    this.mastBendRatio += (targetMastBend - this.mastBendRatio) * (1 - Math.exp(-7 * dt));

    // 4. Continuous Aerodynamic Polar Driven by LIVE Boom Side & Angle (zero force-teleport on gybe!)
    // Full laminar power once the boom is >2.6° onto the leeward side (fixes 31% power loss when sheeted tight!)
    const boomAlignment = clamp((this.boomAngleRad * windSideSign) / 0.045, -0.35, 1.0);
    const sailFillFactor = clamp((boomAlignment + 0.1) / 1.1, 0, 1);
    const rawAoaDeg =
      boomAlignment > 0
        ? Math.max(0, (absAwRel - Math.abs(this.boomAngleRad)) * RAD_TO_DEG)
        : 0;
    const effectiveAoaDeg = effectiveSheet < 0.04 ? 0 : rawAoaDeg;
    this.lastAoaDeg = effectiveAoaDeg;

    const luffing =
      sailFillFactor < 0.35 || effectiveAoaDeg < 4.5 || effectiveSheet < 0.04 || awSpeedMs < 1.0;
    const stalled = !luffing && effectiveAoaDeg > 32;
    this.lastLuffing = luffing;
    this.lastSailFlow = luffing ? 'faseye' : stalled ? 'decroche' : 'optimal';

    const outhaulLiftMul = 1.05 - this.tuning.outHaulTension * 0.1;
    const outhaulDragMul = 1.06 - this.tuning.outHaulTension * 0.14;

    let cl = 0;
    let cd = spec.dragFactor * 0.78;
    if (effectiveSheet >= 0.04 && awSpeedMs >= 0.8 && sailFillFactor > 0.05) {
      if (effectiveAoaDeg <= 22) {
        // Authentic laminar sail polar: crisp surge as AoA enters 14°-22° sweet spot
        const tLift = clamp(effectiveAoaDeg / 20, 0, 1);
        cl =
          Math.sin(tLift * (Math.PI * 0.5)) *
          1.56 *
          spec.liftFactor *
          outhaulLiftMul *
          sailFillFactor;
        const inducedCd = (cl * cl) / (Math.PI * aero.aspectRatio);
        cd =
          (spec.dragFactor * 0.65 + 0.00052 * effectiveAoaDeg * effectiveAoaDeg) * outhaulDragMul +
          inducedCd;
      } else {
        // Real over-sheeting stall: pulling sheet too tight kills drive & adds heeling drag!
        const stallT = clamp((effectiveAoaDeg - 22) / 58, 0, 1);
        cl =
          (1.56 * (1 - stallT * 0.72) + 0.14 * Math.sin(effectiveAoaDeg * DEG_TO_RAD * 2)) *
          spec.liftFactor *
          outhaulLiftMul *
          sailFillFactor;
        const inducedCd = (cl * cl) / (Math.PI * aero.aspectRatio);
        cd = (spec.dragFactor * 0.9 + 0.34 + stallT * 1.08) * outhaulDragMul + inducedCd;
      }
    } else {
      cd = spec.dragFactor * 0.84;
    }

    const cosHeel = Math.max(0.25, Math.cos(this.heelRad));
    const effectiveArea = this.tuning.sailAreaM2 * cosHeel;

    const q = 0.5 * AIR_DENSITY * awSpeedMs * awSpeedMs * effectiveArea;
    const liftN = q * cl;
    const dragN = q * cd;

    const sinAw = Math.sin(absAwRel);
    const cosAw = Math.cos(absAwRel);

    let driveForceN = liftN * sinAw - dragN * cosAw;
    const lateralMagN = liftN * cosAw + dragN * sinAw;
    // Lateral force follows smooth boomAlignment so it passes smoothly through 0 during gybes & tacks!
    let lateralForceN = windSideSign * lateralMagN * clamp(boomAlignment, -0.25, 1.0);

    if (this.capsized || isStandingCountdown) {
      driveForceN = 0;
      lateralForceN = 0;
    }

    this.lastDriveForceN = driveForceN;
    this.lastLateralForceN = lateralForceN;
    this.lastLiftForceN = liftN;
    this.lastDragForceN = dragN;
    this.lastSailEfficiency = luffing ? 0 : clamp(cl / (1.52 * spec.liftFactor), 0, 1);
    this.sheetTensionN = luffing ? 0 : Math.round((Math.hypot(liftN, dragN) * 0.34 * effectiveSheet) / 3.5);

    const baseCamber = 0.26 - this.tuning.outHaulTension * 0.12 - sheetBlockFactor * 0.05;
    const targetCamber = luffing
      ? 0.05
      : clamp((baseCamber + (q / 860) * 0.58) * sailFillFactor, 0.08, 0.88);
    this.sailCamber += (targetCamber - this.sailCamber) * (1 - Math.exp(-7.5 * dt));

    // 5. Surface & Rolling
    const surfaceInfo = getSurfaceAt(this.x, this.z, this.terrainId, this.sandType);
    this.lastSurface = surfaceInfo;

    const inWaterNow = surfaceInfo.surface === 'bache' || surfaceInfo.surface === 'mer';
    if (
      inWaterNow &&
      !this.inWaterPreviously &&
      this.race.phase === 'running' &&
      this.race.examMode
    ) {
      this.race.examWaterPenaltyCount += 1;
    }
    this.inWaterPreviously = inWaterNow;

    const totalMassKg = spec.massKg + this.tuning.pilotMassKg + this.tuning.ballastKg;
    const idealBar =
      surfaceInfo.surface === 'sable_mou'
        ? 1.0
        : surfaceInfo.surface === 'bitume'
          ? 2.2
          : 1.5;
    const pressurePenalty = 1 + Math.abs(this.tuning.tirePressureBar - idealBar) * 0.18;

    const absSpeed = Math.max(0, this.speedMs);
    const headwindMs = Math.max(0, awFwd);
    const rollingDragN =
      totalMassKg * 9.81 * spec.rollingResistance * surfaceInfo.rollingMultiplier * pressurePenalty;
    const hullAeroDragN = 0.5 * AIR_DENSITY * aero.hullCdA * headwindMs * headwindMs;

    // Realistic hydrodynamic plowing drag: severe bogging in ocean surf ('mer'), realistic splash drag in shallow 'bache'
    let waterDragN = 0;
    if (surfaceInfo.surface === 'mer') {
      waterDragN =
        (520 + surfaceInfo.waterDepthM * 2600) * absSpeed * absSpeed + 640 * absSpeed;
    } else if (surfaceInfo.waterDepthM > 0.01) {
      waterDragN = surfaceInfo.waterDepthM * 680 * absSpeed * absSpeed;
    }

    // Induced cornering tire-slip scrub: zero phantom braking in a straight line;
    // real speed scrub only builds when carving hard and sliding the rear tires on sand!
    const excessSlipRad = Math.max(0, Math.abs(this.slipAngleDeg) - 2.0) * DEG_TO_RAD;
    const cornerLatForceN = Math.abs(totalMassKg * this.speedMs * this.yawRateRadS);
    const tireDriftScrubN = excessSlipRad * cornerLatForceN * 0.48;
    const frontPlowN = Math.abs(this.steerRad) * absSpeed * (11 + this.realismLevel * 10);
    const sharpCarveBoost =
      this.noviceUpwindBrakeAssist && Math.abs(this.steerRad) > 0.34 ? 1.32 : 1.0;
    const steerScrubN = (tireDriftScrubN + frontPlowN) * sharpCarveBoost;

    // Detect pilot foot-push departure from a stop (or head-to-wind dead zone) when steering off the wind.
    // Inside the dead zone (<= 24°), turning either direction bears away; otherwise steer must move away from wind.
    const steeringAwayFromWind = twRelDeg <= 24 || this.input.steer * twRight < -0.02;
    const isEscapingSeaEdge =
      surfaceInfo.surface === 'mer' &&
      !this.capsized &&
      !isStandingCountdown &&
      this.speedMs < 2.1 &&
      fwdX > 0.14;
    const wantsStartLaunch =
      !this.brakingToWind &&
      !this.capsized &&
      !isStandingCountdown &&
      surfaceInfo.surface !== 'mer' &&
      this.speedMs < 2.25 &&
      Math.abs(this.input.steer) > 0.15 &&
      steeringAwayFromWind;
    // Authentic land-yacht feedback: if the sail is pulled tight (> 56%) while stopped in the dead zone,
    // the stalled sail resists forward launch until you ease the sheet (turning remains possible).
    const sailBlockedAtStop = twRelDeg <= 40 && effectiveSheet > 0.56;
    const isLaunchFootPush = wantsStartLaunch && !sailBlockedAtStop;

    // Brisk upwind stop assist ("arrêt face au vent") ONLY in Version Découverte;
    // suppressed while actively launching off the wind so it never blocks a head-to-wind departure.
    let upwindStopDragN = 0;
    if (this.noviceUpwindBrakeAssist && !isLaunchFootPush) {
      const headwindAlign = clamp(1 - twRelDeg / 48, 0, 1);
      const sheetReleaseFactor = luffing ? 1 : clamp(1 - effectiveSheet / 0.30, 0, 1);
      upwindStopDragN =
        headwindAlign * sheetReleaseFactor * (260 + 26 * absSpeed + 16 * headwindMs);
    }

    const brakeDragN = this.brakingToWind ? 260 : 0;

    if (isStandingCountdown) {
      this.speedMs = 0;
    } else if (this.capsized) {
      this.speedMs = Math.max(0, this.speedMs - 6.5 * dt);
    } else {
      const resistiveMag =
        rollingDragN + hullAeroDragN + waterDragN + steerScrubN + upwindStopDragN + brakeDragN;
      let netForceN = driveForceN;

      // Pilot foot-push when starting from a stop (including head-to-wind with an open sail)
      if (isLaunchFootPush) {
        const pushTaper = clamp(1 - this.speedMs / 2.35, 0.28, 1.0);
        netForceN += 210 * pushTaper;
      } else if (isEscapingSeaEdge) {
        // Gentle foot-push back toward dry sand so rolling into the sea edge never traps a beginner
        netForceN += 280;
      }

      if (this.speedMs > 0.04) {
        netForceN -= resistiveMag;
      } else if (netForceN <= rollingDragN * 0.85) {
        // Never roll backwards when stopped or head-to-wind
        netForceN = 0;
        this.speedMs = 0;
      } else {
        netForceN -= rollingDragN * 0.85;
      }

      const prevSpeedMs = this.speedMs;
      const accelMs2 = netForceN / totalMassKg;
      const maxSpeedMs =
        this.terrainId === 'karting'
          ? aero.maxSpeedKartingMs
          : surfaceInfo.surface === 'mer'
            ? 3.2
            : aero.maxSpeedBeachMs;
      this.speedMs = clamp(this.speedMs + accelMs2 * dt, 0, maxSpeedMs);
      if (surfaceInfo.surface === 'mer') {
        // Immediate surf bogging deceleration so you can never plane across the ocean
        this.speedMs *= Math.exp(-3.8 * dt);
      }
      this.lastAccelMs2 = clamp((this.speedMs - prevSpeedMs) / Math.max(0.001, dt), -14, 14);
    }
    if (isStandingCountdown || this.capsized) {
      this.lastAccelMs2 = 0;
    }

    // 6. Authentic Progressive Palonnier Steering, Yaw Inertia, Front Understeer & Sand Drift
    const feel = STEER_FEEL_SPECS[this.steerFeel];
    // Natural progressive front-wheel lock: nimble buoy carving at low/mid speed, calm rock-steady precision at high speed
    const speedSteerScale = 1 / (1 + Math.max(0, this.speedMs - 2.5) * 0.175);
    const maxSteerAngleRad = 0.48 * speedSteerScale;
    // Non-linear steering curve: calm precision around straight-ahead, progressive bite when carving buoys
    const rawSteerIn = clamp(this.input.steer, -1, 1);
    const curvedSteerIn = Math.sign(rawSteerIn) * Math.pow(Math.abs(rawSteerIn), 1.45);
    const targetSteerRad = curvedSteerIn * maxSteerAngleRad;
    // Progressive footbar push vs crisp caster return-to-center proportional to rolling speed
    const casterReturnBoost = 1 + clamp(this.speedMs / 15, 0, 1.05);
    const steerSmooth =
      Math.abs(rawSteerIn) > 0.02
        ? feel.rampRate * 1.35
        : feel.returnRate * 1.9 * casterReturnBoost;
    this.steerRad += (targetSteerRad - this.steerRad) * (1 - Math.exp(-steerSmooth * dt));

    if (!this.capsized && !isStandingCountdown) {
      // Effective dynamic wheelbase keeps the compact Ludic calm & predictable instead of nervous at speed
      const wheelbaseM = Math.max(2.38, spec.hullLengthM * 0.85);
      const casterGripBonus = 1 + Math.abs(Math.sin(this.steerRad)) * 0.08;
      const grip = surfaceInfo.gripMultiplier * casterGripBonus;

      // Progressive front-wheel understeer when demanding excessive lock on soft/wet sand at high speed
      const frontDemand = Math.abs(this.steerRad) * Math.max(0, this.speedMs - 5.5) * 0.115;
      const understeerMul = 1 / (1 + Math.max(0, frontDemand - grip * 0.50) * 0.82);

      // True rolling-wheel kinematics + foot-push pivot at rest so the pilot can ALWAYS
      // turn out of head-to-wind, soft sand, or the sea edge without ever locking up
      const isFootPivotAtRest = Math.abs(this.input.steer) > 0.12 && this.speedMs < 1.35;
      const effectiveTurnSpeed = isLaunchFootPush
        ? Math.max(this.speedMs, 1.45)
        : isFootPivotAtRest
          ? Math.max(this.speedMs, 1.15)
          : this.speedMs < 0.2
            ? 0
            : this.speedMs;
      const rawYawRate =
        (effectiveTurnSpeed / wheelbaseM) *
        Math.tan(this.steerRad) *
        Math.min(1.12, grip) *
        understeerMul;

      // Subtle authentic weather helm: gentle upwind tendency when heeled without snatching the front wheel
      const heelLuffBias =
        this.speedMs > 4.0 && Math.abs(this.heelRad) > 0.12
          ? -Math.sign(this.heelRad) * Math.min(0.055, (Math.abs(this.heelRad) - 0.12) * 0.14)
          : 0;

      // Speed-tapered yaw ceiling: nimble around buoys, never snaps violently into a spin at high speed
      const maxYawForSpeed = clamp(1.05 - Math.max(0, this.speedMs - 4.5) * 0.035, 0.68, 1.05);
      const targetYawRate = clamp(rawYawRate + heelLuffBias, -maxYawForSpeed, maxYawForSpeed);
      // Smooth rotational chassis yaw inertia
      const yawResponseLambda = clamp(7.2 - this.speedMs * 0.14, 3.8, 7.2);
      this.yawRateRadS += (targetYawRate - this.yawRateRadS) * (1 - Math.exp(-yawResponseLambda * dt));
      this.headingRad = normalizeAngleRad(this.headingRad + this.yawRateRadS * dt);

      // Authentic balloon-tire lateral tracking: straight-line sailing holds on rails (minimal leeway <= 1.8°),
      // while aggressive high-speed buoy carving progressively kicks the rear axle into controllable sand drift!
      const maxGripForceN = totalMassKg * 9.81 * grip * 1.15;
      const turnCentrifugalN = totalMassKg * this.speedMs * this.yawRateRadS;
      const sailLeewayDeg =
        clamp(lateralForceN / Math.max(320, maxGripForceN), -1, 1) * (1.8 / Math.max(0.7, grip));
      const cornerLoadFrac = clamp(-turnCentrifugalN / Math.max(280, maxGripForceN), -1.1, 1.1);
      const absCorner = Math.abs(cornerLoadFrac);
      const cornerDriftDeg =
        absCorner <= 0.35
          ? absCorner * 3.0
          : 1.05 + Math.pow(absCorner - 0.35, 1.45) * 16.0;
      const rawSlipDeg =
        sailLeewayDeg + Math.sign(cornerLoadFrac) * (cornerDriftDeg / Math.max(0.75, grip));
      const targetSlipDeg = this.speedMs > 1.8 ? clamp(rawSlipDeg, -14.0, 14.0) : 0;
      this.slipAngleDeg += (targetSlipDeg - this.slipAngleDeg) * (1 - Math.exp(-7.5 * dt));

      const travelHeading = this.headingRad + this.slipAngleDeg * DEG_TO_RAD;
      const newFwdX = Math.sin(travelHeading);
      const newFwdZ = -Math.cos(travelHeading);
      const stepDist = this.speedMs * dt;
      this.x += newFwdX * stepDist;
      this.z += newFwdZ * stepDist;
      this.distanceTraveledM += stepDist;
      this.wheelSpinRad += stepDist / 0.26;
    } else {
      this.yawRateRadS *= Math.exp(-8 * dt);
    }

    // Physical Buoy / Start-Post Contact (weighted soft beach pylons bend & scrub speed instead of ghosting!)
    this.stepBuoyCollisions();

    // Boundaries & Rocks (hard shoreline limit prevents sailing out into the ocean!)
    const minX = this.terrainId === 'karting' ? -92 : BEACH_BOUNDS.seaEdgeX - 2.4;
    const maxX = this.terrainId === 'karting' ? 92 : BEACH_BOUNDS.duneEdgeX;
    const minZ = this.terrainId === 'karting' ? -195 : BEACH_BOUNDS.minZ;
    const maxZ = this.terrainId === 'karting' ? 195 : BEACH_BOUNDS.maxZ;

    if (this.x < minX) {
      this.x = minX;
      this.speedMs = Math.min(this.speedMs * 0.45, 1.8);
    }
    if (this.x > maxX) {
      this.x = maxX;
      this.speedMs *= 0.65;
    }
    if (this.z < minZ) {
      this.z = minZ;
      this.speedMs *= 0.65;
    }
    if (this.z > maxZ) {
      this.z = maxZ;
      this.speedMs *= 0.65;
    }

    // 7. Authentic Newtonian Elastic Heeling (progressive, controllable 2-wheel lift & balance!)
    const activeSailPreset = SAIL_SIZE_PRESETS[this.tuning.sailSizeId];
    const effectiveMastH = activeSailPreset ? activeSailPreset.mastHeightM : spec.mastHeightM;
    // Low swept-foot sail center of effort + full rear-axle track keeps normal cruising planted on 3 wheels
    const ceHeightM = effectiveMastH * 0.41;
    const halfTrackM = spec.axleWidthM * 0.5 * (0.98 + (chassis.stiffnessMul - 0.92) * 0.15);
    // Static righting moment about leeward wheel contact patch (N·m)
    const rightingBaseNm = totalMassKg * 9.81 * halfTrackM * 1.12;
    this.lastRightingMomentNm = rightingBaseNm;

    let aeroTorqueNm = 0;
    if (!this.capsized && !isStandingCountdown) {
      // Realistic low-slung seated pilot CG (~0.22 m above sand) so carving doesn't violently snap-flip the yacht
      const turnLatAccel = clamp(this.speedMs * this.yawRateRadS, -9.5, 9.5);
      const centrifugalTorque = -turnLatAccel * totalMassKg * 0.22;
      const absHeel = Math.abs(this.heelRad);
      // Natural sail twist & vertical projection spill as the rig heels over
      const heelAeroSpill = Math.pow(Math.max(0.25, Math.cos(absHeel)), 1.5);
      aeroTorqueNm = lateralForceN * ceHeightM * heelAeroSpill + centrifugalTorque;
      this.lastHeelingMomentNm = Math.abs(aeroTorqueNm);

      // Progressive single-pivot righting arm: gives the pilot a forgiving, controllable 2-wheel balance window
      const rightingRatio = clamp(Math.cos(absHeel) - 0.14 * Math.sin(absHeel), 0.22, 1.0);
      const currentRightingNm = rightingBaseNm * rightingRatio;

      const inertia = totalMassKg * 2.15;
      const damping = -this.heelVelRadS * 7.8;

      if (absHeel < 0.004 && Math.abs(aeroTorqueNm) <= rightingBaseNm) {
        // Planted solidly on all 3 wheels with zero chatter
        this.heelRad = 0;
        this.heelVelRadS = 0;
      } else {
        const prevSign = Math.sign(this.heelRad);
        const prevVel = this.heelVelRadS;
        const activeSide = absHeel >= 0.004 ? prevSign : Math.sign(aeroTorqueNm);
        const netRollTorque = aeroTorqueNm - activeSide * currentRightingNm;

        this.heelVelRadS += (netRollTorque / inertia + damping) * dt;
        this.heelRad += this.heelVelRadS * dt;

        if (
          prevSign !== 0 &&
          Math.sign(this.heelRad) !== prevSign &&
          Math.abs(aeroTorqueNm) <= rightingBaseNm * 1.04
        ) {
          // Tire & fiberglass-axle touchdown cushion thump instead of dead snap!
          const touchdownImpact = clamp(Math.abs(prevVel) * 0.16, 0, 0.36);
          this.suspensionVelY -= touchdownImpact;
          this.heelRad = 0;
          this.heelVelRadS = 0;
        }
      }

      const absHeelDeg = Math.abs(this.heelRad) * RAD_TO_DEG;

      if (absHeelDeg >= spec.maxHeelCapsizeDeg) {
        this.capsized = true;
        this.heelRad = Math.sign(this.heelRad) * (74 * DEG_TO_RAD);
        this.heelVelRadS = 0;
        if (this.race.phase === 'running' && this.race.examMode) {
          this.race.examCapsizeCount += 1;
        }
      }
    } else if (this.capsized) {
      this.lastHeelingMomentNm = 0;
    }

    // Live 3-Wheel Load Distribution (kg) & Fiberglass Axle Flex (°)
    const frontStaticKg = totalMassKg * 0.28;
    const rearTotalKg = totalMassKg - frontStaticKg;
    const transferRatio = clamp(aeroTorqueNm / Math.max(1, rightingBaseNm), -1, 1);
    const isHeelingRight = this.heelRad > 0.015;
    const isHeelingLeft = this.heelRad < -0.015;
    this.loadFrontKg = this.capsized ? 0 : frontStaticKg * Math.max(0.45, Math.cos(this.heelRad));
    if (this.capsized) {
      this.loadLeftKg = 0;
      this.loadRightKg = 0;
    } else if (isHeelingRight) {
      this.loadLeftKg = 0;
      this.loadRightKg = rearTotalKg * Math.cos(this.heelRad);
    } else if (isHeelingLeft) {
      this.loadRightKg = 0;
      this.loadLeftKg = rearTotalKg * Math.cos(this.heelRad);
    } else {
      this.loadLeftKg = Math.max(0, rearTotalKg * 0.5 * (1 - transferRatio));
      this.loadRightKg = Math.max(0, rearTotalKg * 0.5 * (1 + transferRatio));
    }

    const flexCompliance = this.tuning.chassis === '20PEM' ? 1.0 : 0.72;
    const targetFlexDeg =
      clamp(aeroTorqueNm / Math.max(1, rightingBaseNm), -1.3, 1.3) * 5.2 * flexCompliance;
    this.axleFlexDeg += (targetFlexDeg - this.axleFlexDeg) * (1 - Math.exp(-10 * dt));

    // 8. Authentic Chassis Suspension Heave, Surface Micro-Relief & Longitudinal Pitch
    const dist = this.distanceTraveledM;
    const speedFactor = clamp(this.speedMs / 16, 0, 1.2);
    let bumpTargetY = 0;
    let bumpRollTarget = 0;
    if (!this.capsized && this.speedMs > 0.4) {
      if (this.sandType === 'ridins' || surfaceInfo.surface === 'ridins') {
        // Rhythmic sand washboard ripples felt in the axle & cockpit!
        bumpTargetY =
          (Math.sin(dist * 2.9) * 0.024 + Math.sin(dist * 6.3 + 1.1) * 0.011) * speedFactor;
        bumpRollTarget = Math.cos(dist * 2.5 + 0.6) * 0.026 * speedFactor;
      } else if (this.sandType === 'mou' || surfaceInfo.surface === 'sable_mou') {
        // Soft sand undulating sink + gentle rolling heave
        bumpTargetY =
          -0.014 * clamp(this.speedMs / 6, 0, 1) +
          Math.sin(dist * 0.95) * 0.016 * speedFactor;
        bumpRollTarget = Math.sin(dist * 0.78 + 0.4) * 0.018 * speedFactor;
      } else if (surfaceInfo.surface === 'bache' || surfaceInfo.surface === 'mer') {
        // Shallow water splash ripple & slight nose drag
        bumpTargetY = Math.sin(dist * 3.8) * 0.014 * speedFactor - 0.01;
        bumpRollTarget = Math.cos(dist * 3.1) * 0.014 * speedFactor;
      } else {
        // Hard firm beach sand: subtle micro-grain speed vibration
        bumpTargetY =
          (Math.sin(dist * 4.2) * 0.007 + Math.cos(dist * 9.1) * 0.004) * speedFactor;
        bumpRollTarget = Math.sin(dist * 2.4) * 0.008 * speedFactor;
      }
    }

    // Damped fiberglass-beam & balloon-tire vertical suspension spring
    const suspStiff = 92;
    const suspDamp = 13.5;
    this.suspensionVelY +=
      ((bumpTargetY - this.suspensionY) * suspStiff - this.suspensionVelY * suspDamp) * dt;
    this.suspensionY = clamp(this.suspensionY + this.suspensionVelY * dt, -0.065, 0.065);
    this.surfaceRollRad += (bumpRollTarget - this.surfaceRollRad) * (1 - Math.exp(-12 * dt));

    // Longitudinal pitch: subtle squat on gust acceleration, nose-dip on braking/water plow
    const targetPitchRad = this.capsized
      ? 0
      : clamp(this.lastAccelMs2 * 0.0072, -0.048, 0.045) +
        (this.sandType === 'ridins' ? Math.cos(dist * 2.9) * 0.011 * speedFactor : 0);
    const pitchStiff = 52;
    const pitchDamp = 10.5;
    this.pitchVelRadS +=
      ((targetPitchRad - this.pitchRad) * pitchStiff - this.pitchVelRadS * pitchDamp) * dt;
    this.pitchRad = clamp(this.pitchRad + this.pitchVelRadS * dt, -0.075, 0.075);

    if (this.race.phase === 'running') {
      this.stepRaceProgress(dt);
    }

    this.stepIsrrOrangeZoneReferee();
  }

  private stepIsrrOrangeZoneReferee(): void {
    const marks =
      this.activeObstacleMarks.length > 0
        ? this.activeObstacleMarks
        : this.race.phase !== 'idle'
          ? this.getActiveCourseMarks()
          : [];

    let hasAnyOrangeZone = false;
    for (let i = 0; i < marks.length; i++) {
      if (marks[i].orangeZone) {
        hasAnyOrangeZone = true;
        break;
      }
    }

    if (!hasAnyOrangeZone) {
      this.inOrangeZoneMarkId = null;
      this.isrrAlert = null;
      this.prevXForIsrr = this.x;
      this.prevZForIsrr = this.z;
      return;
    }

    const nowMs = performance.now();
    if (this.isrrAlert && nowMs - this.isrrAlert.atMs > 4200) {
      this.isrrAlert = null;
    }

    let currentZoneId: string | null = null;
    const isRacing = this.race.phase === 'running';

    for (let i = 0; i < marks.length; i++) {
      const m = marks[i];
      if (!m.orangeZone) continue;
      const oz = computeOrangeZoneGeometry(marks, i);
      if (!oz) continue;

      // 1. ISRR Art. 2.8 & 3.7: Impassable Line [IM, TM] crossing detection
      if (this.timeSec >= this.isrrImpassableCooldownUntil && this.speedMs > 0.5) {
        const crossedSeg = segmentsIntersect2D(
          this.prevXForIsrr,
          this.prevZForIsrr,
          this.x,
          this.z,
          oz.im.x,
          oz.im.z,
          oz.tm.x,
          oz.tm.z,
        );
        const segInfo = pointToSegmentDist2D(
          this.x,
          this.z,
          oz.im.x,
          oz.im.z,
          oz.tm.x,
          oz.tm.z,
        );
        const distToTm = Math.hypot(this.x - oz.tm.x, this.z - oz.tm.z);
        // Ignore tight legal buoy rounding within 2.4 m of TM itself
        const clippedCones = segInfo.dist < 0.95 && segInfo.t > 0.04 && segInfo.t < 0.92 && distToTm > 2.4;

        if ((crossedSeg && distToTm > 2.2) || clippedCones) {
          this.isrrImpassableCooldownUntil = this.timeSec + 4.0;
          const penaltyAdded = isRacing ? 5 : 0;
          if (isRacing) {
            this.race.penaltySec += penaltyAdded;
            this.race.elapsedSec += penaltyAdded;
          }
          this.isrrAlert = {
            kind: 'impassable_line',
            markLabel: oz.markLabel,
            message: isRacing
              ? 'Ligne infranchissable coupée (ISRR Art. 2.8) · +5 s'
              : 'Ligne infranchissable coupée (ISRR Art. 2.8) · Contourne la bouée !',
            penaltyAddedSec: penaltyAdded,
            atMs: nowMs,
          };
        }
      }

      // 2. ISRR Art. 2.8: Orange Zone entry order & inside-overlap priority check
      const playerInside = pointInPolygon2D(this.x, this.z, oz.polygon);
      if (playerInside) {
        currentZoneId = oz.markId;
        if (!this.playerZoneEntryTime.has(oz.markId)) {
          this.playerZoneEntryTime.set(oz.markId, this.timeSec);
        }
      } else {
        this.playerZoneEntryTime.delete(oz.markId);
      }

      // Track rival entry order in this Orange Zone
      for (let r = 0; r < this.orangeZoneRivals.length; r++) {
        const rival = this.orangeZoneRivals[r];
        const key = `${oz.markId}:${rival.id}`;
        const rivalInside = pointInPolygon2D(rival.x, rival.z, oz.polygon);
        if (rivalInside) {
          if (!this.rivalZoneEntryTime.has(key)) {
            this.rivalZoneEntryTime.set(key, this.timeSec);
          }

          // Check inside-overlap violation: pursuing yacht cannot pass between impassable line and a moving yacht that entered first
          if (
            playerInside &&
            this.timeSec >= this.isrrPriorityCooldownUntil &&
            this.speedMs > 1.2 &&
            rival.speedMs > 1.0
          ) {
            const pEntry = this.playerZoneEntryTime.get(oz.markId) ?? this.timeSec;
            const rEntry = this.rivalZoneEntryTime.get(key) ?? this.timeSec;
            if (rEntry < pEntry - 0.15) {
              const playerLat =
                (this.x - oz.im.x) * oz.outwardNormal.x + (this.z - oz.im.z) * oz.outwardNormal.z;
              const rivalLat =
                (rival.x - oz.im.x) * oz.outwardNormal.x +
                (rival.z - oz.im.z) * oz.outwardNormal.z;
              const dRival = Math.hypot(this.x - rival.x, this.z - rival.z);
              if (playerLat > 0 && playerLat < rivalLat - 0.85 && dRival < 9.5) {
                this.isrrPriorityCooldownUntil = this.timeSec + 4.5;
                const penaltyAdded = isRacing ? 5 : 0;
                if (isRacing) {
                  this.race.penaltySec += penaltyAdded;
                  this.race.elapsedSec += penaltyAdded;
                }
                this.isrrAlert = {
                  kind: 'priority_overlap',
                  markLabel: oz.markLabel,
                  message: `Priorité zone orange non respectée sur ${rival.name} (Art. 2.8)${isRacing ? ' · +5 s' : ''}`,
                  penaltyAddedSec: penaltyAdded,
                  atMs: nowMs,
                };
              }
            }
          }
        } else {
          this.rivalZoneEntryTime.delete(key);
        }
      }
    }

    this.inOrangeZoneMarkId = currentZoneId;
    this.prevXForIsrr = this.x;
    this.prevZForIsrr = this.z;
  }

  private stepBuoyCollisions(): void {
    const marks =
      this.activeObstacleMarks.length > 0
        ? this.activeObstacleMarks
        : this.race.phase !== 'idle'
          ? this.getActiveCourseMarks()
          : [];
    if (marks.length === 0) return;

    const fwdX = Math.sin(this.headingRad);
    const fwdZ = -Math.cos(this.headingRad);

    const resolvePostContact = (
      hitKey: string,
      label: string,
      px: number,
      pz: number,
      contactR: number,
    ) => {
      const dx = this.x - px;
      const dz = this.z - pz;
      const distSq = dx * dx + dz * dz;
      if (distSq >= contactR * contactR) return;

      const dist = Math.sqrt(distSq);
      const nx = dist > 0.001 ? dx / dist : 1;
      const nz = dist > 0.001 ? dz / dist : 0;
      const overlap = contactR - dist;

      // Gentle physical separation so the yacht deflects around the pylon rather than ghosting through it
      this.x += nx * overlap * 0.72;
      this.z += nz * overlap * 0.72;

      const prevHit = this.markHits.get(hitKey);
      if (!prevHit || this.timeSec - prevHit.timeSec > 0.65) {
        const hitStrength = clamp(this.speedMs / 9.5, 0.35, 1.0);
        this.markHits.set(hitKey, {
          dirX: -nx,
          dirZ: -nz,
          strength: hitStrength,
          timeSec: this.timeSec,
        });
        // Soft weighted-pylon brush: realistic speed scrub, axle bump, and glancing yaw deflection
        this.speedMs *= 0.8;
        this.suspensionVelY -= 0.24 * hitStrength;
        const glanceCross = fwdX * nz - fwdZ * nx;
        this.yawRateRadS += clamp(glanceCross * 0.55 * hitStrength, -0.45, 0.45);
        this.callbacks.onBuoyHit?.(label);
      }
    };

    for (let i = 0; i < marks.length; i++) {
      const m = marks[i];
      if (m.kind === 'start') {
        resolvePostContact(`${m.id}_L`, m.label, m.x - 12, m.z, 1.55);
        resolvePostContact(`${m.id}_R`, m.label, m.x + 12, m.z, 1.55);
      } else {
        resolvePostContact(m.id, m.label, m.x, m.z, 1.55);
      }
    }
  }

  private stepRaceProgress(dt: number): void {
    this.ghostRecordTimer += dt;
    if (this.ghostRecordTimer >= 0.12) {
      this.ghostRecordTimer = 0;
      this.recordingGhost.push({
        t: this.race.elapsedSec,
        x: this.x,
        z: this.z,
        headingRad: this.headingRad,
        heelRad: this.heelRad,
        boomAngleRad: this.boomAngleRad,
      });
    }

    const marks = this.getActiveCourseMarks();
    const targetMark = marks[this.race.nextMarkIndex];
    if (!targetMark) return;

    if (this.roundingTracker.update(marks, this.race.nextMarkIndex, this.x, this.z)) {
      const nextIdx = (this.race.nextMarkIndex + 1) % marks.length;
      const crossedStartFinish = this.race.nextMarkIndex === 0;

      if (crossedStartFinish) {
        const lapTime = this.race.elapsedSec - this.lapStartSec;
        this.race.lastLapSec = lapTime;
        this.lapStartSec = this.race.elapsedSec;

        if (this.race.currentLap >= this.race.totalLaps) {
          this.race.phase = 'finished';
          this.recordingGhost.push({
            t: this.race.elapsedSec,
            x: this.x,
            z: this.z,
            headingRad: this.headingRad,
            heelRad: this.heelRad,
            boomAngleRad: this.boomAngleRad,
          });
          const record: RaceRecord = {
            id: `${Date.now()}`,
            courseId: this.race.courseId,
            yachtId: this.yachtId,
            timeSec: this.race.elapsedSec,
            windKts: Math.round(this.wind.speedKts),
            dateIso: new Date().toISOString(),
            ghost: this.recordingGhost.slice(),
          };
          if (
            !this.race.examMode &&
            (this.race.bestTimeSec === null || record.timeSec < this.race.bestTimeSec)
          ) {
            this.race.bestTimeSec = record.timeSec;
            this.activeGhost = record.ghost;
          }
          this.callbacks.onGatePassed?.(true, true, this.race.examMode ? undefined : record);
        } else {
          this.race.currentLap += 1;
          this.race.nextMarkIndex = 1;
          this.callbacks.onGatePassed?.(true, false);
        }
      } else {
        this.race.nextMarkIndex = nextIdx;
        this.callbacks.onGatePassed?.(false, false);
      }
    }
  }

  private computeHazardAlert(): HazardAlertInfo {
    if (this.terrainId === 'karting') {
      return { kind: 'none', severity: 'none', distanceM: 999, label: '', advice: '' };
    }

    const surface = this.lastSurface.surface;
    if (surface === 'mer') {
      return {
        kind: 'water',
        severity: 'inside',
        distanceM: 0,
        label: "Dans l'eau · Bord de mer",
        advice: 'Braque vers la plage (droite) ou clique Redresser',
      };
    }
    if (surface === 'bache') {
      return {
        kind: 'bache',
        severity: 'inside',
        distanceM: 0,
        label: "Passage dans une bâche d'eau",
        advice: 'Garde ton cap souple et choque un peu si ça tire',
      };
    }
    if (surface === 'sable_mou') {
      return {
        kind: 'soft_sand',
        severity: 'inside',
        distanceM: 0,
        label: 'Zone de sable mou',
        advice: 'Le sable mou freine fort · Reviens vers la plage ferme',
      };
    }

    const fwdX = Math.sin(this.headingRad);
    const fwdZ = -Math.cos(this.headingRad);
    const lookaheadM = clamp(this.speedMs * 2.6, 18, 42);

    // 1. Approaching the ocean shoreline (x <= seaEdgeX)
    const distToSeaX = Math.max(0, this.x - BEACH_BOUNDS.seaEdgeX);
    if ((fwdX < -0.14 && distToSeaX <= lookaheadM) || distToSeaX <= 12) {
      const distAlongPath = fwdX < -0.14 ? Math.round(distToSeaX / Math.abs(fwdX)) : Math.round(distToSeaX);
      if (distAlongPath <= 42 || distToSeaX <= 12) {
        return {
          kind: 'water',
          severity: 'approaching',
          distanceM: Math.max(1, Math.min(40, distAlongPath)),
          label: `Bord de mer proche (${Math.max(1, Math.min(40, distAlongPath))} m)`,
          advice: 'Anticipe : vire vers la plage pour éviter les vagues',
        };
      }
    }

    // 2. Approaching a shallow beach water pool ('bache') ahead along heading
    const pools = WATER_POOLS_BY_TERRAIN[this.terrainId] ?? [];
    if (pools.length > 0 && this.speedMs > 1.2) {
      let nearestBacheM = 999;
      for (const stepDist of [9, 17, 26]) {
        if (stepDist > lookaheadM) break;
        const sx = this.x + fwdX * stepDist;
        const sz = this.z + fwdZ * stepDist;
        for (let i = 0; i < pools.length; i++) {
          const p = pools[i];
          const nx = (sx - p.x) / (p.rx + 2.5);
          const nz = (sz - p.z) / (p.rz + 2.5);
          if (nx * nx + nz * nz <= 1) {
            nearestBacheM = Math.min(nearestBacheM, stepDist);
            break;
          }
        }
        if (nearestBacheM < 999) break;
      }
      if (nearestBacheM < 999) {
        return {
          kind: 'bache',
          severity: 'approaching',
          distanceM: nearestBacheM,
          label: `Bâche d'eau devant (${nearestBacheM} m)`,
          advice: 'Contourne la flaque ou lève un peu le pied',
        };
      }
    }

    // 3. Approaching the soft sand band (x >= softSandStartX)
    const distToSoftX = Math.max(0, BEACH_BOUNDS.softSandStartX - this.x);
    if (fwdX > 0.16 && distToSoftX <= lookaheadM) {
      const distAlongPath = Math.round(distToSoftX / fwdX);
      if (distAlongPath <= 36) {
        return {
          kind: 'soft_sand',
          severity: 'approaching',
          distanceM: Math.max(1, distAlongPath),
          label: `Zone de sable mou (${Math.max(1, distAlongPath)} m)`,
          advice: 'Anticipe : vire vers la mer pour rester sur sable dur',
        };
      }
    }

    // 4. Approaching the dune boundary
    const distToDuneX = Math.max(0, BEACH_BOUNDS.duneEdgeX - this.x);
    if (distToDuneX <= 16) {
      return {
        kind: 'dune',
        severity: 'approaching',
        distanceM: Math.max(1, Math.round(distToDuneX)),
        label: `Pied de dune proche (${Math.max(1, Math.round(distToDuneX))} m)`,
        advice: 'Vire vers la gauche pour revenir sur la plage',
      };
    }

    return { kind: 'none', severity: 'none', distanceM: 999, label: '', advice: '' };
  }

  public getTelemetry(): SimTelemetry {
    const effectiveSheet = clamp(this.input.sheetTrim, 0, 1);
    return {
      x: this.x,
      z: this.z,
      headingDeg: (((this.headingRad * RAD_TO_DEG) % 360) + 360) % 360,
      speedMs: this.speedMs,
      speedKts: Math.abs(this.speedMs) * MS_TO_KTS,
      speedKmh: Math.abs(this.speedMs) * 3.6,
      slipAngleDeg: this.slipAngleDeg,
      trueWindKts: this.currentWindKts,
      trueWindFromDeg: this.currentWindFromDeg,
      trueWindRelDeg: this.lastTrueWindRelDeg,
      apparentWindKts: this.lastApparentWindKts,
      apparentWindRelDeg: this.lastApparentWindRelDeg,
      pointOfSail: this.lastPointOfSail,
      aoaDeg: this.lastAoaDeg,
      sailFlow: this.lastSailFlow,
      heelDeg: this.heelRad * RAD_TO_DEG,
      pitchDeg: this.pitchRad * RAD_TO_DEG,
      heaveM: this.suspensionY,
      surfaceRollDeg: this.surfaceRollRad * RAD_TO_DEG,
      yawRateDegS: this.yawRateRadS * RAD_TO_DEG,
      axleFlexDeg: this.axleFlexDeg,
      loadFrontKg: this.loadFrontKg,
      loadLeftKg: this.loadLeftKg,
      loadRightKg: this.loadRightKg,
      steerDeg: this.steerRad * RAD_TO_DEG,
      mastBendRatio: this.mastBendRatio,
      sheetTensionN: this.sheetTensionN,
      capsized: this.capsized,
      sheetTrim: this.input.sheetTrim,
      effectiveSheetTrim: effectiveSheet,
      assistSheet: this.assistSheet,
      brakingToWind: this.brakingToWind,
      steer: this.input.steer,
      boomAngleDeg: this.boomAngleRad * RAD_TO_DEG,
      sailEfficiency: this.lastSailEfficiency,
      luffing: this.lastLuffing,
      surface: this.lastSurface.surface,
      sandType: this.sandType,
      sailSizeId: this.tuning.sailSizeId,
      waterDepthM: this.lastSurface.waterDepthM,
      hazardAlert: this.computeHazardAlert(),
      driveForceN: this.lastDriveForceN,
      lateralForceN: this.lastLateralForceN,
      liftForceN: this.lastLiftForceN,
      dragForceN: this.lastDragForceN,
      heelingMomentNm: this.lastHeelingMomentNm,
      rightingMomentNm: this.lastRightingMomentNm,
      gustBoostKts: this.manualGustKts,
      realismLevel: this.realismLevel,
      steerFeel: this.steerFeel,
      paused: this.paused,
      timeScale: this.timeScale,
      terrainId: this.terrainId,
      weatherId: this.wind.scenarioId,
      race: { ...this.race },
      inOrangeZoneMarkId: this.inOrangeZoneMarkId,
      isrrAlert: this.isrrAlert ? { ...this.isrrAlert } : null,
      pedestrian: { ...this.pedestrian },
    };
  }
}
