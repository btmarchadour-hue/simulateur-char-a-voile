export type ExperienceLevel = 'novice' | 'sport';

export type NoviceTab = 'pilotage' | 'comprendre';

export type NoviceLessonId =
  | 'wind_allures'
  | 'sheet_trim'
  | 'turns'
  | 'heel_gust'
  | 'safety_stop';

export type AppMode = 'pilotage' | 'course' | 'moniteur' | 'atelier';

export type CameraMode =
  | 'haute'
  | 'char'
  | 'pilote'
  | 'dessus'
  | 'atelier'
  | 'satellite'
  | 'roue'
  | 'pieton';

export type YachtClassId = 'cvbm_ecole' | 'cvbm_perf' | 'cvbm_proto' | 'cvbm_f50';

export type ChassisId = '20PEM' | '10PEM';

export type SchoolSailId = '5.5_red' | '4.2_blue' | '2.4_yellow';

export type TerrainId = 'beach_baches' | 'beach_smooth' | 'st_brevin' | 'karting';

export type WeatherScenarioId =
  | 'sea_breeze'
  | 'side_north'
  | 'side_south'
  | 'offshore_gusty'
  | 'squall_rain';

export type AtmosphereKind = 'sunny' | 'hazy' | 'squall_rain';

export type SteerFeel = 'doux' | 'fin' | 'direct';

export type SpeedUnit = 'kmh' | 'kts';

export type SailFlowState = 'faseye' | 'optimal' | 'decroche';

export type SurfaceType =
  | 'sable_dur'
  | 'sable_mou'
  | 'bache'
  | 'ridins'
  | 'mer'
  | 'bitume'
  | 'herbe';

export type WindMode = 'regulier' | 'risees';

export type PointOfSail =
  | 'Vent debout'
  | 'Près serré'
  | 'Bon plein'
  | 'Travers'
  | 'Largue'
  | 'Grand largue'
  | 'Vent arrière';

export type SailSizeId = '2.5' | '3.5' | '4.5' | '6.0';

export type SandType = 'lisse' | 'mouille' | 'ridins' | 'mou';

export type SpotId =
  | 'lestrevet'
  | 'st_brevin'
  | 'berck'
  | 'st_jean_monts'
  | 'quiberon'
  | 'omaha'
  | 'le_touquet';

export interface SailSizePreset {
  id: SailSizeId;
  label: string;
  shortLabel: string;
  areaM2: number;
  mastHeightM: number;
  boomLengthM: number;
  recommendedWindMinKts: number;
  recommendedWindMaxKts: number;
  windLabel: string;
  hint: string;
}

export interface SandTypePreset {
  id: SandType;
  label: string;
  shortLabel: string;
  description: string;
  rollingMultiplier: number;
  gripMultiplier: number;
  speedNote: string;
}

export interface SpotSpec {
  id: SpotId;
  name: string;
  region: string;
  department: string;
  lat: number;
  lon: number;
  defaultSand: SandType;
  fallbackWindKts: number;
  fallbackWindFromDeg: number;
  fallbackGustsKts: number;
  beachNote: string;
}

export interface SpotLiveWeather {
  spotId: SpotId;
  windKts: number;
  windFromDeg: number;
  gustsKts: number;
  precipitationMm: number;
  weatherCode: number;
  atmosphere: AtmosphereKind;
  suggestedSand: SandType;
  isLive: boolean;
  updatedAtLabel: string;
}

export interface CustomPanoramaSettings {
  dataUrl: string;
  fileName: string;
  rotationDeg: number;
  horizonOffsetDeg: number;
  hide3dReliefs: boolean;
  addedAtLabel: string;
}

export interface SailColorTheme {
  id: string;
  label: string;
  primaryHex: string;
  accentHex: string;
}

export interface YachtCustomization {
  yachtClassId: YachtClassId;
  sailSizeId: SailSizeId;
  hullColor: string;
  sailThemeId: string;
  sailPrimaryColor: string;
  sailAccentColor: string;
  sailNumber: string;
}

export interface ChassisSpec {
  id: ChassisId;
  label: string;
  subtitle: string;
  axleSweepDeg: number;
  clearanceBonusM: number;
  stiffnessMul: number;
  casterAngleDeg: number;
  comfortNote: string;
}

export interface SchoolSailPreset {
  id: SchoolSailId;
  label: string;
  areaM2: number;
  colorHex: string;
  accentHex: string;
  mastRakeDeg: number;
  mastFootOffsetCm: number;
  windHint: string;
}


export interface YachtSpec {
  id: YachtClassId;
  name: string;
  shortName: string;
  subtitle: string;
  sailKind: 'ecole' | 'perf' | 'proto' | 'wing_f50';
  sailAreaM2: number;
  minSailAreaM2: number;
  maxSailAreaM2: number;
  massKg: number;
  axleWidthM: number;
  mastHeightM: number;
  boomLengthM: number;
  hullLengthM: number;
  liftFactor: number;
  dragFactor: number;
  rollingResistance: number;
  maxHeelCapsizeDeg: number;
  narrowTires: boolean;
  hullColor: string;
  sailPrimaryColor: string;
  sailAccentColor: string;
}

export interface RigTuning {
  chassis: ChassisId;
  schoolSailId: SchoolSailId;
  sailSizeId: SailSizeId;
  sailAreaM2: number;
  mastRakeDeg: number;
  mastFootOffsetCm: number;
  outHaulTension: number; // 0 = Creuse, 1 = Plate (live adjustable!)
  boomSheetPoint: number; // 0 = Avant, 1 = Arrière (live adjustable!)
  tirePressureBar: number; // 0.8 to 2.6 bar
  pilotMassKg: number;
  ballastKg: number;
  axleStiffness: number;
  hullColor: string;
  sailPrimaryColor: string;
  sailAccentColor: string;
  seatColor: string;
  pilotSailNumber: string;
}

export interface WindConfig {
  scenarioId: WeatherScenarioId;
  speedKts: number;
  fromDeg: number;
  mode: WindMode;
  turbulence: number;
  dirShiftDeg: number;
  offshoreShadow: boolean;
  atmosphere: AtmosphereKind;
}

export interface WeatherScenarioPreset {
  id: WeatherScenarioId;
  label: string;
  subtitle: string;
  config: WindConfig;
}

export interface TerrainPreset {
  id: TerrainId;
  label: string;
  subtitle: string;
  isAsphalt: boolean;
  isRealBeach?: boolean;
  defaultSpawn: { x: number; z: number; headingRad: number };
}

export interface SimInput {
  steer: number; // -1 (left) to +1 (right)
  sheetTrim: number; // 0 (choqué) to 1 (bordé poulie dans poulie)
}

export interface OrangeZoneSpec {
  /** Distance from Turning Mark (TM) back to Inner Marker (IM) along approach axis (>= 20m per ISRR Art. 3.7) */
  imDistM: number;
  /** Distance from Turning Mark (TM) forward to Outer Marker (OM) beyond TM (>= 30m per ISRR Art. 3.7) */
  omDistM: number;
  /** Outer width of the right-trapezoid orange zone on the rounding side */
  widthM: number;
  /** Side of the approach vector on which the trapezoid lies ('right' for counter-clockwise port rounding, 'left' for clockwise) */
  roundingSide: 'left' | 'right';
}

export interface OrangeZoneGeometry {
  markId: string;
  markLabel: string;
  tm: { x: number; z: number };
  im: { x: number; z: number };
  om: { x: number; z: number };
  /** Outer corner abreast OM (forms right angle with IM-OM axis) */
  outerOm: { x: number; z: number };
  /** Outer corner abreast IM */
  outerIm: { x: number; z: number };
  /** Unit approach vector (from previous mark toward TM) */
  approachDir: { x: number; z: number };
  /** Outward unit normal pointing into the trapezoid rounding zone */
  outwardNormal: { x: number; z: number };
  /** Ordered 4-vertex polygon [IM, OM, outerOm, outerIm] */
  polygon: Array<{ x: number; z: number }>;
}

export interface IsrrAlertInfo {
  kind: 'entered_zone' | 'impassable_line' | 'priority_overlap';
  markLabel: string;
  message: string;
  penaltyAddedSec: number;
  atMs: number;
}

export interface CourseMark {
  id: string;
  label: string;
  x: number;
  z: number;
  radiusM: number;
  kind: 'start' | 'bouee' | 'plot';
  orangeZone?: OrangeZoneSpec;
}

export interface StopZoneConfig {
  x: number;
  z: number;
  headingDeg: number;
}

export interface CoursePreset {
  id: string;
  name: string;
  description: string;
  recommendedTerrain?: TerrainId;
  laps: number;
  spawn: { x: number; z: number; headingRad: number };
  marks: CourseMark[];
}

export interface GhostSample {
  t: number;
  x: number;
  z: number;
  headingRad: number;
  heelRad: number;
  boomAngleRad: number;
}

export interface RaceRecord {
  id: string;
  courseId: string;
  yachtId: YachtClassId;
  timeSec: number;
  windKts: number;
  dateIso: string;
  ghost: GhostSample[];
}

export type RacePhase = 'idle' | 'countdown' | 'running' | 'finished';

export type StartProcedure = 'quick' | 'training_10_15';

export interface RaceState {
  phase: RacePhase;
  courseId: string;
  procedure: StartProcedure;
  countdownSec: number;
  elapsedSec: number;
  currentLap: number;
  totalLaps: number;
  nextMarkIndex: number;
  lastLapSec: number | null;
  bestTimeSec: number | null;
  ghostEnabled: boolean;
  examMode: boolean;
  ocsFlag: boolean;
  penaltySec: number;
  examCapsizeCount: number;
  examWaterPenaltyCount: number;
}

export type DiplomaFrame = 'CQP' | 'BPJEPS';

export type SessionObjective =
  | 'demarrage_arret'
  | 'virements'
  | 'empannages'
  | 'vitesse_reglage'
  | 'louvoyage';

export type PlacementTool = 'none' | 'stop_zone' | 'plot' | 'director_start' | 'director_bouee';

export type EvalCriterionId =
  | 'SAFETY_STOP_ZONE'
  | 'RIG_SUITABILITY'
  | 'COURSE_TRAJECTORY'
  | 'BRIEFING_DELIVERY'
  | 'PEDESTRIAN_PLACEMENT';

export type EvalGrade = 'ACQUIS' | 'A_AJUSTER' | 'NON_ACQUIS';

export interface InstructorSession {
  diploma: DiplomaFrame;
  studentCount: number;
  ffcvLevel: 1 | 2 | 3 | 4;
  objective: SessionObjective;
  stopZone: StopZoneConfig;
  customMarks: CourseMark[];
  evaluation: Record<EvalCriterionId, EvalGrade>;
}

export interface ValidationIssue {
  severity: 'ok' | 'warning' | 'error';
  message: string;
}

export interface WaterPool {
  x: number;
  z: number;
  rx: number;
  rz: number;
  depthM: number;
}

export interface RockObstacle {
  x: number;
  z: number;
  radiusM: number;
}

export interface PolarPoint {
  twaDeg: number;
  speedKmh: number;
  speedKts: number;
  heelDeg: number;
}

export interface TutoProgress {
  stepIndex: number;
  completedSteps: boolean[];
  allDone: boolean;
}

export interface PedestrianState {
  active: boolean;
  x: number;
  z: number;
  yawRad: number;
  studentAutoDrive: boolean;
}

export type ScenarioPresetId =
  | 'tuto_pilotage'
  | 'course_chrono'
  | 'karting_f50'
  | 'moniteur_pieton'
  | 'rd_atelier';

export type HazardKind = 'none' | 'water' | 'bache' | 'soft_sand' | 'dune';

export interface HazardAlertInfo {
  kind: HazardKind;
  severity: 'none' | 'approaching' | 'inside';
  distanceM: number;
  label: string;
  advice: string;
}

export interface SimTelemetry {
  x: number;
  z: number;
  headingDeg: number;
  speedMs: number;
  speedKts: number;
  speedKmh: number;
  slipAngleDeg: number;
  trueWindKts: number;
  trueWindFromDeg: number;
  trueWindRelDeg: number;
  apparentWindKts: number;
  apparentWindRelDeg: number;
  pointOfSail: PointOfSail;
  aoaDeg: number;
  sailFlow: SailFlowState;
  heelDeg: number;
  pitchDeg: number;
  heaveM: number;
  surfaceRollDeg: number;
  yawRateDegS: number;
  axleFlexDeg: number;
  loadFrontKg: number;
  loadLeftKg: number;
  loadRightKg: number;
  steerDeg: number;
  mastBendRatio: number;
  sheetTensionN: number;
  capsized: boolean;
  sheetTrim: number;
  effectiveSheetTrim: number;
  assistSheet: boolean;
  brakingToWind: boolean;
  steer: number;
  boomAngleDeg: number;
  sailEfficiency: number;
  luffing: boolean;
  surface: SurfaceType;
  sandType: SandType;
  sailSizeId: SailSizeId;
  waterDepthM: number;
  hazardAlert: HazardAlertInfo;
  driveForceN: number;
  lateralForceN: number;
  liftForceN: number;
  dragForceN: number;
  heelingMomentNm: number;
  rightingMomentNm: number;
  gustBoostKts: number;
  realismLevel: number;
  steerFeel: SteerFeel;
  paused: boolean;
  timeScale: number;
  terrainId: TerrainId;
  weatherId: WeatherScenarioId;
  race: RaceState;
  inOrangeZoneMarkId: string | null;
  isrrAlert: IsrrAlertInfo | null;
  pedestrian: PedestrianState;
}
