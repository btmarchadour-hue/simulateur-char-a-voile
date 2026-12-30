import type {
  ChassisId,
  ChassisSpec,
  CourseMark,
  CoursePreset,
  EvalCriterionId,
  InstructorSession,
  OrangeZoneGeometry,
  RockObstacle,
  SailColorTheme,
  SailSizeId,
  SailSizePreset,
  SandType,
  SandTypePreset,
  SchoolSailId,
  SchoolSailPreset,
  SessionObjective,
  SpotId,
  SpotSpec,
  SteerFeel,
  SurfaceType,
  TerrainId,
  TerrainPreset,
  ValidationIssue,
  WaterPool,
  WeatherScenarioId,
  WeatherScenarioPreset,
  YachtClassId,
  YachtSpec,
} from './types';

export const SAIL_SIZE_PRESETS: Record<SailSizeId, SailSizePreset> = {
  '2.5': {
    id: '2.5',
    label: '2,5 m²',
    shortLabel: '2.5',
    areaM2: 2.5,
    mastHeightM: 3.75,
    boomLengthM: 1.78,
    recommendedWindMinKts: 20,
    recommendedWindMaxKts: 35,
    windLabel: 'Vent fort (20+ nds)',
    hint: 'Compacte et très maniable dans les rafales fortes.',
  },
  '3.5': {
    id: '3.5',
    label: '3,5 m²',
    shortLabel: '3.5',
    areaM2: 3.5,
    mastHeightM: 4.25,
    boomLengthM: 2.02,
    recommendedWindMinKts: 15,
    recommendedWindMaxKts: 21,
    windLabel: 'Brise soutenue (15–21 nds)',
    hint: 'Idéale pour accélérer sereinement sans trop lever la roue.',
  },
  '4.5': {
    id: '4.5',
    label: '4,5 m²',
    shortLabel: '4.5',
    areaM2: 4.5,
    mastHeightM: 4.75,
    boomLengthM: 2.28,
    recommendedWindMinKts: 10,
    recommendedWindMaxKts: 16,
    windLabel: 'Vent médium (10–16 nds)',
    hint: 'Polyvalente et équilibrée : le meilleur choix pour débuter.',
  },
  '6.0': {
    id: '6.0',
    label: '6,0 m²',
    shortLabel: '6',
    areaM2: 6.0,
    mastHeightM: 5.35,
    boomLengthM: 2.58,
    recommendedWindMinKts: 5,
    recommendedWindMaxKts: 12,
    windLabel: 'Vent léger (6–12 nds)',
    hint: 'Grande puissance pour glisser vite même par petit temps.',
  },
};

export const SAIL_SIZE_LIST: SailSizePreset[] = [
  SAIL_SIZE_PRESETS['2.5'],
  SAIL_SIZE_PRESETS['3.5'],
  SAIL_SIZE_PRESETS['4.5'],
  SAIL_SIZE_PRESETS['6.0'],
];

export function recommendSailSizeForWind(windKts: number): SailSizeId {
  if (windKts >= 20) return '2.5';
  if (windKts >= 15) return '3.5';
  if (windKts >= 10.5) return '4.5';
  return '6.0';
}

export const SAND_TYPE_PRESETS: Record<SandType, SandTypePreset> = {
  lisse: {
    id: 'lisse',
    label: 'Sable lisse',
    shortLabel: 'Lisse',
    description: 'Sable dur et bien tassé : roulement fluide et excellente accroche.',
    rollingMultiplier: 0.92,
    gripMultiplier: 1.06,
    speedNote: 'Rapide & stable',
  },
  mouille: {
    id: 'mouille',
    label: 'Sable mouillé',
    shortLabel: 'Mouillé',
    description: 'Marée descendante miroir : très roulant, fines gerbes d’eau et légère glisse.',
    rollingMultiplier: 0.85,
    gripMultiplier: 0.94,
    speedNote: 'Très rapide · glissant',
  },
  ridins: {
    id: 'ridins',
    label: 'Sable à ridins',
    shortLabel: 'Ridins',
    description: 'Plage ondulée par la marée : petites vagues de sable qui freinent un peu.',
    rollingMultiplier: 1.32,
    gripMultiplier: 0.9,
    speedNote: 'Technique · ondulé',
  },
  mou: {
    id: 'mou',
    label: 'Sable mou',
    shortLabel: 'Mou',
    description: 'Sable sec et profond : freine fortement les roues et soulève des gerbes de sable.',
    rollingMultiplier: 2.05,
    gripMultiplier: 0.76,
    speedNote: 'Freinant · sec',
  },
};

export const SAND_TYPE_LIST: SandTypePreset[] = [
  SAND_TYPE_PRESETS.lisse,
  SAND_TYPE_PRESETS.mouille,
  SAND_TYPE_PRESETS.ridins,
  SAND_TYPE_PRESETS.mou,
];

export const FRENCH_SPOTS: SpotSpec[] = [
  {
    id: 'lestrevet',
    name: 'Plage de Lestrevet',
    region: 'Finistère · Baie de Douarnenez',
    department: '29',
    lat: 48.191,
    lon: -4.274,
    defaultSand: 'lisse',
    fallbackWindKts: 16,
    fallbackWindFromDeg: 270,
    fallbackGustsKts: 21,
    beachNote: 'Spot mythique de Plomodiern : 4 km de sable ferme face à la brise atlantique.',
  },
  {
    id: 'st_brevin',
    name: 'Saint-Brevin-les-Pins',
    region: 'Loire-Atlantique',
    department: '44',
    lat: 47.246,
    lon: -2.172,
    defaultSand: 'lisse',
    fallbackWindKts: 14,
    fallbackWindFromDeg: 265,
    fallbackGustsKts: 18,
    beachNote: 'Grande plage de sable ferme bordée de pins maritimes.',
  },
  {
    id: 'berck',
    name: 'Berck-sur-Mer',
    region: 'Côte d’Opale',
    department: '62',
    lat: 50.405,
    lon: 1.564,
    defaultSand: 'mouille',
    fallbackWindKts: 17,
    fallbackWindFromDeg: 245,
    fallbackGustsKts: 22,
    beachNote: 'Spot historique du char à voile, immense estran roulant.',
  },
  {
    id: 'st_jean_monts',
    name: 'Saint-Jean-de-Monts',
    region: 'Vendée',
    department: '85',
    lat: 46.786,
    lon: -2.074,
    defaultSand: 'lisse',
    fallbackWindKts: 13,
    fallbackWindFromDeg: 280,
    fallbackGustsKts: 16,
    beachNote: '8 km de plage plate, idéale pour les longs bords au travers.',
  },
  {
    id: 'quiberon',
    name: 'Penthièvre · Quiberon',
    region: 'Morbihan',
    department: '56',
    lat: 47.554,
    lon: -3.138,
    defaultSand: 'ridins',
    fallbackWindKts: 16,
    fallbackWindFromDeg: 255,
    fallbackGustsKts: 21,
    beachNote: 'Côte sauvage ventilée avec bancs de sable et ridins de marée.',
  },
  {
    id: 'omaha',
    name: 'Asnelles · Omaha',
    region: 'Normandie',
    department: '14',
    lat: 49.338,
    lon: -0.583,
    defaultSand: 'mouille',
    fallbackWindKts: 15,
    fallbackWindFromDeg: 305,
    fallbackGustsKts: 19,
    beachNote: 'Large plage normande très roulante à marée basse.',
  },
  {
    id: 'le_touquet',
    name: 'Le Touquet-Paris-Plage',
    region: 'Pas-de-Calais',
    department: '62',
    lat: 50.524,
    lon: 1.58,
    defaultSand: 'mou',
    fallbackWindKts: 18,
    fallbackWindFromDeg: 230,
    fallbackGustsKts: 24,
    beachNote: 'Vaste plage nordique, sable sec en haut de plage et brise franche.',
  },
];

export const SPOT_BY_ID: Record<SpotId, SpotSpec> = FRENCH_SPOTS.reduce(
  (acc, spot) => {
    acc[spot.id] = spot;
    return acc;
  },
  {} as Record<SpotId, SpotSpec>,
);

export const HULL_COLOR_PALETTE: Array<{ hex: string; label: string }> = [
  { hex: '#1d63dc', label: 'Bleu Ludic' },
  { hex: '#ea580c', label: 'Orange Racing' },
  { hex: '#dc2626', label: 'Rouge Club' },
  { hex: '#eab308', label: 'Jaune Soleil' },
  { hex: '#10b981', label: 'Émeraude' },
  { hex: '#f8fafc', label: 'Blanc Pur' },
  { hex: '#1e293b', label: 'Carbone' },
];

export const SAIL_COLOR_THEMES: SailColorTheme[] = [
  { id: 'ludic_white', label: 'Ludic Blanc / Noir', primaryHex: '#f6f8fa', accentHex: '#111827' },
  { id: 'white_lagoon', label: 'Blanc / Lagon Ludic', primaryHex: '#f8fafc', accentHex: '#0c8aa6' },
  { id: 'white_blue', label: 'Blanc / Bleu CVBM', primaryHex: '#f8fafc', accentHex: '#1152b8' },
  { id: 'white_red', label: 'Blanc / Rouge', primaryHex: '#f8fafc', accentHex: '#dc2626' },
  { id: 'carbon_cyan', label: 'Carbone / Cyan', primaryHex: '#0f172a', accentHex: '#38bdf8' },
  { id: 'yellow_dark', label: 'Jaune / Carbone', primaryHex: '#facc15', accentHex: '#0f172a' },
  { id: 'orange_white', label: 'Orange / Blanc', primaryHex: '#ea580c', accentHex: '#f8fafc' },
  { id: 'emerald_white', label: 'Émeraude / Blanc', primaryHex: '#059669', accentHex: '#f8fafc' },
];


export const CHASSIS_SPECS: Record<ChassisId, ChassisSpec> = {
  '20PEM': {
    id: '20PEM',
    label: '20PEM',
    subtitle: 'Essieu fibre 20° · Coque basse · Confort',
    axleSweepDeg: 20,
    clearanceBonusM: 0,
    stiffnessMul: 0.92,
    casterAngleDeg: 47.5,
    comfortNote: 'Amortit mieux les bâches et les ridins.',
  },
  '10PEM': {
    id: '10PEM',
    label: '10PEM',
    subtitle: 'Essieu fibre 10° reculé · Rigide · Garde +2,7 cm',
    axleSweepDeg: 10,
    clearanceBonusM: 0.027,
    stiffnessMul: 1.14,
    casterAngleDeg: 47.5,
    comfortNote: 'Plus direct et rigide en pointe de vitesse.',
  },
};

export const SCHOOL_SAIL_PRESETS: Record<SchoolSailId, SchoolSailPreset> = {
  '5.5_red': {
    id: '5.5_red',
    label: '5,5 m² Rouge',
    areaM2: 5.5,
    colorHex: '#f8fafc',
    accentHex: '#dc2626',
    mastRakeDeg: 11,
    mastFootOffsetCm: -2.5,
    windHint: 'Vent léger à médium (8–16 nds)',
  },
  '4.2_blue': {
    id: '4.2_blue',
    label: '4,2 m² Bleue',
    areaM2: 4.2,
    colorHex: '#f8fafc',
    accentHex: '#0284c7',
    mastRakeDeg: 12.5,
    mastFootOffsetCm: 4,
    windHint: 'Brise soutenue (15–22 nds)',
  },
  '2.4_yellow': {
    id: '2.4_yellow',
    label: '2,4 m² Jaune',
    areaM2: 2.4,
    colorHex: '#f8fafc',
    accentHex: '#eab308',
    mastRakeDeg: 15,
    mastFootOffsetCm: 15,
    windHint: 'Vent fort / grain (20–32 nds)',
  },
};

export const SCHOOL_SAIL_LIST: SchoolSailPreset[] = [
  SCHOOL_SAIL_PRESETS['5.5_red'],
  SCHOOL_SAIL_PRESETS['4.2_blue'],
  SCHOOL_SAIL_PRESETS['2.4_yellow'],
];

export const YACHT_SPECS: Record<YachtClassId, YachtSpec> = {
  cvbm_ecole: {
    id: 'cvbm_ecole',
    name: 'Seagull Ludic · CVBM',
    shortName: 'Ludic',
    subtitle: 'Châssis inox tubulaire · Siège coque · Mât Alu · Roues Ballon 4.00×8',
    sailKind: 'ecole',
    sailAreaM2: 4.5,
    minSailAreaM2: 2.5,
    maxSailAreaM2: 6.0,
    massKg: 48,
    axleWidthM: 2.18,
    mastHeightM: 4.55,
    boomLengthM: 2.24,
    hullLengthM: 2.66,
    liftFactor: 1.0,
    dragFactor: 0.132,
    rollingResistance: 0.0195,
    maxHeelCapsizeDeg: 52,
    narrowTires: false,
    hullColor: '#1d63dc',
    sailPrimaryColor: '#f6f8fa',
    sailAccentColor: '#111827',
  },
  cvbm_perf: {
    id: 'cvbm_perf',
    name: 'CVBM Perf',
    shortName: 'Perf',
    subtitle: 'Voile Perf / Twist · Mât Alu 6082 · Polyvalent',
    sailKind: 'perf',
    sailAreaM2: 5.5,
    minSailAreaM2: 3.8,
    maxSailAreaM2: 6.2,
    massKg: 44,
    axleWidthM: 2.22,
    mastHeightM: 5.0,
    boomLengthM: 2.44,
    hullLengthM: 3.14,
    liftFactor: 1.12,
    dragFactor: 0.12,
    rollingResistance: 0.0185,
    maxHeelCapsizeDeg: 46,
    narrowTires: false,
    hullColor: '#ea580c',
    sailPrimaryColor: '#f8fafc',
    sailAccentColor: '#0ea5e9',
  },
  cvbm_proto: {
    id: 'cvbm_proto',
    name: 'CVBM Proto Carbone',
    shortName: 'Proto',
    subtitle: 'Voile Fourreau · Carbone Conique · Rapide',
    sailKind: 'proto',
    sailAreaM2: 6.1,
    minSailAreaM2: 4.8,
    maxSailAreaM2: 7.0,
    massKg: 38,
    axleWidthM: 2.12,
    mastHeightM: 5.45,
    boomLengthM: 2.65,
    hullLengthM: 3.38,
    liftFactor: 1.28,
    dragFactor: 0.102,
    rollingResistance: 0.015,
    maxHeelCapsizeDeg: 44,
    narrowTires: false,
    hullColor: '#1e293b',
    sailPrimaryColor: '#0f172a',
    sailAccentColor: '#38bdf8',
  },
  cvbm_f50: {
    id: 'cvbm_f50',
    name: 'CVBM Aile F50',
    shortName: 'Aile F50',
    subtitle: 'Aile Rigide 2 éléments · Carbone Race · Pneus étroits',
    sailKind: 'wing_f50',
    sailAreaM2: 6.5,
    minSailAreaM2: 5.2,
    maxSailAreaM2: 7.5,
    massKg: 35,
    axleWidthM: 2.05,
    mastHeightM: 5.75,
    boomLengthM: 2.75,
    hullLengthM: 3.55,
    liftFactor: 1.44,
    dragFactor: 0.086,
    rollingResistance: 0.0125,
    maxHeelCapsizeDeg: 42,
    narrowTires: true,
    hullColor: '#0f172a',
    sailPrimaryColor: '#f59e0b',
    sailAccentColor: '#0f172a',
  },
};

export const YACHT_CLASS_LIST: YachtSpec[] = [
  YACHT_SPECS.cvbm_ecole,
  YACHT_SPECS.cvbm_perf,
  YACHT_SPECS.cvbm_proto,
  YACHT_SPECS.cvbm_f50,
];

export const SEAT_COLOR_PALETTE: Array<{ hex: string; label: string }> = [
  { hex: '#0f172a', label: 'Carbone' },
  { hex: '#f8fafc', label: 'Blanc' },
  { hex: '#0284c7', label: 'Océan' },
  { hex: '#ea580c', label: 'Orange' },
  { hex: '#10b981', label: 'Émeraude' },
  { hex: '#e11d48', label: 'Rouge' },
  { hex: '#f59e0b', label: 'Ambre' },
];

export const STEER_FEEL_SPECS: Record<
  SteerFeel,
  { id: SteerFeel; label: string; rampRate: number; returnRate: number; hint: string }
> = {
  doux: {
    id: 'doux',
    label: 'Doux',
    rampRate: 2.0,
    returnRate: 4.5,
    hint: 'Très progressif · idéal brise forte ou découverte',
  },
  fin: {
    id: 'fin',
    label: 'Fin',
    rampRate: 3.2,
    returnRate: 5.8,
    hint: 'Équilibre précis · idéal en pointe de vitesse',
  },
  direct: {
    id: 'direct',
    label: 'Direct',
    rampRate: 5.4,
    returnRate: 8.2,
    hint: 'Réponse vive · empannages et slalom rapides',
  },
};

export const TERRAIN_PRESETS: Record<TerrainId, TerrainPreset> = {
  beach_baches: {
    id: 'beach_baches',
    label: 'Bancs & bâches',
    subtitle: 'Plage Atlantique · fines bâches parallèles 7–14 m',
    isAsphalt: false,
    defaultSpawn: { x: 0, z: 110, headingRad: 0 },
  },
  beach_smooth: {
    id: 'beach_smooth',
    label: 'Plage lisse + taches',
    subtitle: 'Sable dur rapide · rares flaques & ridins',
    isAsphalt: false,
    defaultSpawn: { x: 4, z: 110, headingRad: 0 },
  },
  st_brevin: {
    id: 'st_brevin',
    label: 'Saint-Brevin (44250)',
    subtitle: 'Loire-Atlantique · plage 3,8 km · pins maritimes & bancs',
    isAsphalt: false,
    isRealBeach: true,
    defaultSpawn: { x: -4, z: 130, headingRad: 0 },
  },
  karting: {
    id: 'karting',
    label: 'Circuit Karting',
    subtitle: 'Bitume rapide · grip max · vibreurs & herbe hors-piste',
    isAsphalt: true,
    defaultSpawn: { x: -44, z: 60, headingRad: 0 },
  },
};

export const TERRAIN_LIST: TerrainPreset[] = [
  TERRAIN_PRESETS.beach_baches,
  TERRAIN_PRESETS.beach_smooth,
  TERRAIN_PRESETS.st_brevin,
  TERRAIN_PRESETS.karting,
];

export const WEATHER_SCENARIOS: Record<WeatherScenarioId, WeatherScenarioPreset> = {
  sea_breeze: {
    id: 'sea_breeze',
    label: 'Brise thermique',
    subtitle: 'Mer 270° · 13 nds régulier',
    config: {
      scenarioId: 'sea_breeze',
      speedKts: 13,
      fromDeg: 270,
      mode: 'regulier',
      turbulence: 0.14,
      dirShiftDeg: 5,
      offshoreShadow: false,
      atmosphere: 'sunny',
    },
  },
  side_north: {
    id: 'side_north',
    label: 'Side Nord',
    subtitle: 'Longue plage 10° · 16 nds',
    config: {
      scenarioId: 'side_north',
      speedKts: 16,
      fromDeg: 10,
      mode: 'risees',
      turbulence: 0.2,
      dirShiftDeg: 8,
      offshoreShadow: false,
      atmosphere: 'hazy',
    },
  },
  side_south: {
    id: 'side_south',
    label: 'Side Sud',
    subtitle: 'Longue plage 190° · 16 nds',
    config: {
      scenarioId: 'side_south',
      speedKts: 16,
      fromDeg: 190,
      mode: 'risees',
      turbulence: 0.2,
      dirShiftDeg: 8,
      offshoreShadow: false,
      atmosphere: 'hazy',
    },
  },
  offshore_gusty: {
    id: 'offshore_gusty',
    label: 'Terre rafaleux',
    subtitle: 'Dunes 90° · dévente & claques',
    config: {
      scenarioId: 'offshore_gusty',
      speedKts: 15,
      fromDeg: 90,
      mode: 'risees',
      turbulence: 0.62,
      dirShiftDeg: 26,
      offshoreShadow: true,
      atmosphere: 'sunny',
    },
  },
  squall_rain: {
    id: 'squall_rain',
    label: 'Grain & pluie',
    subtitle: 'Perturbé 245° · 22 nds + pluie 3D',
    config: {
      scenarioId: 'squall_rain',
      speedKts: 22,
      fromDeg: 245,
      mode: 'risees',
      turbulence: 0.48,
      dirShiftDeg: 18,
      offshoreShadow: false,
      atmosphere: 'squall_rain',
    },
  },
};

export const WEATHER_LIST: WeatherScenarioPreset[] = [
  WEATHER_SCENARIOS.sea_breeze,
  WEATHER_SCENARIOS.side_north,
  WEATHER_SCENARIOS.side_south,
  WEATHER_SCENARIOS.offshore_gusty,
  WEATHER_SCENARIOS.squall_rain,
];

export const BEACH_BOUNDS = {
  seaEdgeX: -102,
  softSandStartX: 68,
  duneEdgeX: 112,
  minZ: -850,
  maxZ: 850,
};

export const WATER_POOLS_BY_TERRAIN: Record<TerrainId, WaterPool[]> = {
  beach_baches: [
    { x: -58, z: -85, rx: 14, rz: 52, depthM: 0.14 },
    { x: -64, z: 115, rx: 13, rz: 46, depthM: 0.12 },
    { x: -38, z: 25, rx: 10, rz: 28, depthM: 0.09 },
    { x: -54, z: -235, rx: 14, rz: 38, depthM: 0.13 },
  ],
  beach_smooth: [
    { x: -72, z: -135, rx: 8, rz: 24, depthM: 0.06 },
    { x: -68, z: 165, rx: 7, rz: 20, depthM: 0.06 },
  ],
  st_brevin: [
    { x: -66, z: -175, rx: 10, rz: 74, depthM: 0.11 },
    { x: -58, z: 18, rx: 9, rz: 66, depthM: 0.1 },
    { x: -64, z: 195, rx: 11, rz: 68, depthM: 0.11 },
    { x: -24, z: -55, rx: 7, rz: 44, depthM: 0.07 },
  ],
  karting: [],
};

export const WATER_POOLS: WaterPool[] = WATER_POOLS_BY_TERRAIN.beach_baches;

export const ROCK_OBSTACLES: RockObstacle[] = [
  { x: 92, z: -150, radiusM: 4.5 },
  { x: 96, z: -45, radiusM: 3.8 },
  { x: 88, z: 78, radiusM: 4.2 },
  { x: 95, z: 195, radiusM: 5.0 },
  { x: 90, z: -260, radiusM: 4.0 },
];

export const KARTING_TRACK = {
  rxOuter: 64,
  rzOuter: 158,
  rxInner: 30,
  rzInner: 118,
};

export function isOnKartingAsphalt(x: number, z: number): boolean {
  const outer = (x / KARTING_TRACK.rxOuter) ** 2 + (z / KARTING_TRACK.rzOuter) ** 2;
  const inner = (x / KARTING_TRACK.rxInner) ** 2 + (z / KARTING_TRACK.rzInner) ** 2;
  const onOval = outer <= 1.0 && inner >= 1.0;
  const onPitLane = Math.abs(x + 47) < 11 && Math.abs(z) < 92;
  return onOval || onPitLane;
}

export function getSurfaceAt(
  x: number,
  z: number,
  terrainId: TerrainId = 'beach_baches',
  sandType: SandType = 'lisse',
): {
  surface: SurfaceType;
  waterDepthM: number;
  rollingMultiplier: number;
  gripMultiplier: number;
} {
  if (terrainId === 'karting') {
    if (isOnKartingAsphalt(x, z)) {
      return {
        surface: 'bitume',
        waterDepthM: 0,
        rollingMultiplier: 0.68,
        gripMultiplier: 1.38,
      };
    }
    return {
      surface: 'herbe',
      waterDepthM: 0,
      rollingMultiplier: 2.6,
      gripMultiplier: 0.7,
    };
  }

  if (x < BEACH_BOUNDS.seaEdgeX) {
    const intoSeaM = BEACH_BOUNDS.seaEdgeX - x;
    const depth = Math.min(1.8, 0.22 + intoSeaM * 0.24);
    return {
      surface: 'mer',
      waterDepthM: depth,
      rollingMultiplier: 18 + depth * 22,
      gripMultiplier: 0.42,
    };
  }

  // Shallow pools exist on wet foreshore ('mouille') or beach_baches
  const pools =
    sandType === 'mouille'
      ? WATER_POOLS_BY_TERRAIN.beach_baches
      : sandType === 'lisse'
        ? WATER_POOLS_BY_TERRAIN.beach_smooth
        : WATER_POOLS_BY_TERRAIN[terrainId];
  for (const pool of pools) {
    const dx = (x - pool.x) / pool.rx;
    const dz = (z - pool.z) / pool.rz;
    const d2 = dx * dx + dz * dz;
    if (d2 < 1.0) {
      const depth = pool.depthM * (1 - d2);
      return {
        surface: 'bache',
        waterDepthM: depth,
        rollingMultiplier: 2.6 + depth * 16,
        gripMultiplier: 0.76,
      };
    }
  }

  if (x > BEACH_BOUNDS.softSandStartX) {
    const softness = Math.min(1, (x - BEACH_BOUNDS.softSandStartX) / 36);
    return {
      surface: 'sable_mou',
      waterDepthM: 0,
      rollingMultiplier: 1.75 + softness * 2.4,
      gripMultiplier: 0.72,
    };
  }

  const preset = SAND_TYPE_PRESETS[sandType];
  if (sandType === 'mou') {
    return {
      surface: 'sable_mou',
      waterDepthM: 0,
      rollingMultiplier: preset.rollingMultiplier,
      gripMultiplier: preset.gripMultiplier,
    };
  }
  if (sandType === 'ridins') {
    const rippleBump = 1 + Math.max(0, Math.sin(x * 0.45 + z * 0.08)) * 0.16;
    return {
      surface: 'ridins',
      waterDepthM: 0,
      rollingMultiplier: preset.rollingMultiplier * rippleBump,
      gripMultiplier: preset.gripMultiplier,
    };
  }
  if (sandType === 'mouille') {
    return {
      surface: 'sable_dur',
      waterDepthM: 0.008,
      rollingMultiplier: preset.rollingMultiplier,
      gripMultiplier: preset.gripMultiplier,
    };
  }

  return {
    surface: 'sable_dur',
    waterDepthM: 0,
    rollingMultiplier: preset.rollingMultiplier,
    gripMultiplier: preset.gripMultiplier,
  };
}

export const COURSE_PRESETS: CoursePreset[] = [
  {
    id: 'test_2',
    name: 'Test 2 bouées',
    description: 'Prise en main : petit aller-retour court (130 m) pour travailler les virages',
    recommendedTerrain: 'beach_smooth',
    laps: 2,
    spawn: { x: 6, z: 54, headingRad: 0 },
    marks: [
      { id: 'start', label: 'Bouée 1 · Départ', x: 6, z: 65, radiusM: 12, kind: 'start' },
      { id: 'm1', label: 'Bouée 2 · Nord', x: 10, z: -65, radiusM: 12, kind: 'bouee' },
    ],
  },
  {
    id: 'test_3',
    name: 'Test 3 bouées',
    description: 'Prise en main : mini-triangle école pour tester toutes les allures',
    recommendedTerrain: 'beach_smooth',
    laps: 2,
    spawn: { x: 10, z: 52, headingRad: 0 },
    marks: [
      { id: 'start', label: 'Bouée 1 · Départ', x: 10, z: 62, radiusM: 12, kind: 'start' },
      { id: 'm1', label: 'Bouée 2 · Nord-Est', x: 34, z: -58, radiusM: 12, kind: 'bouee' },
      { id: 'm2', label: 'Bouée 3 · Bas de Plage', x: -24, z: -12, radiusM: 12, kind: 'bouee' },
    ],
  },
  {
    id: 'banane',
    name: 'Banane Côtière',
    description: 'Aller-retour rapide parallèle au trait de côte (3 tours)',
    recommendedTerrain: 'beach_baches',
    laps: 3,
    spawn: { x: 0, z: 120, headingRad: 0 },
    marks: [
      { id: 'start', label: 'Ligne Départ / Arrivée', x: 0, z: 95, radiusM: 13, kind: 'start' },
      { id: 'm1', label: 'Bouée Nord (Au vent)', x: 6, z: -135, radiusM: 12, kind: 'bouee' },
      { id: 'm2', label: 'Bouée Sud (Sous le vent)', x: 2, z: 135, radiusM: 12, kind: 'bouee' },
    ],
  },
  {
    id: 'triangle',
    name: 'Triangle Olympique',
    description: 'Près, travers rapide et largue technique (2 tours)',
    recommendedTerrain: 'beach_smooth',
    laps: 2,
    spawn: { x: 18, z: 115, headingRad: 0 },
    marks: [
      { id: 'start', label: 'Ligne Départ / Arrivée', x: 18, z: 90, radiusM: 13, kind: 'start' },
      { id: 'm1', label: 'Bouée Nord-Est', x: 46, z: -120, radiusM: 12, kind: 'bouee' },
      { id: 'm2', label: 'Bouée Bas de Plage', x: -34, z: -30, radiusM: 12, kind: 'bouee' },
      { id: 'm3', label: 'Bouée Sud', x: 22, z: 125, radiusM: 12, kind: 'bouee' },
    ],
  },
  {
    id: 'sailgp',
    name: 'Stade SailGP',
    description: 'Départ lancé travers + portes rapides haute vitesse (2 tours)',
    recommendedTerrain: 'st_brevin',
    laps: 2,
    spawn: { x: 28, z: 145, headingRad: 0 },
    marks: [
      { id: 'start', label: 'Porte Départ SailGP', x: 28, z: 115, radiusM: 13, kind: 'start' },
      { id: 'm1', label: 'Bouée Reach 1', x: -12, z: 10, radiusM: 11, kind: 'bouee' },
      { id: 'm2', label: 'Porte Nord', x: 24, z: -155, radiusM: 12, kind: 'bouee' },
      { id: 'm3', label: 'Porte Sud', x: 34, z: 145, radiusM: 12, kind: 'bouee' },
    ],
  },
  {
    id: 'karting_gp',
    name: 'Karting GP',
    description: 'Circuit bitume ultra-rapide · grip maximal (3 tours)',
    recommendedTerrain: 'karting',
    laps: 3,
    spawn: { x: -46, z: 65, headingRad: 0 },
    marks: [
      { id: 'start', label: 'Ligne Stands Karting', x: -46, z: 30, radiusM: 13, kind: 'start' },
      { id: 'm1', label: 'Virage Nord', x: 0, z: -136, radiusM: 12, kind: 'bouee' },
      { id: 'm2', label: 'Ligne Droite Est', x: 46, z: 0, radiusM: 12, kind: 'bouee' },
      { id: 'm3', label: 'Épingle Sud', x: 0, z: 136, radiusM: 12, kind: 'bouee' },
    ],
  },
  {
    id: 'isrr_banane',
    name: 'Banane ISRR · Zones Orange',
    description: 'Parcours officiel FFCV/FISLY (ISRR Art. 3.7) · Zones orange & lignes infranchissables (3 tours)',
    recommendedTerrain: 'beach_baches',
    laps: 3,
    spawn: { x: -6, z: 132, headingRad: 0 },
    marks: [
      { id: 'start', label: 'Ligne Départ / Arrivée ISRR', x: -6, z: 110, radiusM: 14, kind: 'start' },
      {
        id: 'm1',
        label: 'Bouée Nord (Zone Orange)',
        x: 6,
        z: -145,
        radiusM: 15,
        kind: 'bouee',
        orangeZone: { imDistM: 25, omDistM: 35, widthM: 34, roundingSide: 'right' },
      },
      {
        id: 'm2',
        label: 'Bouée Sud (Zone Orange)',
        x: -8,
        z: 145,
        radiusM: 15,
        kind: 'bouee',
        orangeZone: { imDistM: 25, omDistM: 35, widthM: 34, roundingSide: 'right' },
      },
    ],
  },
  {
    id: 'isrr_trapeze',
    name: 'Trapèze ISRR · Zones Orange',
    description: 'Parcours officiel FFCV/FISLY 3 marques de parcours avec zones orange & arbitrage (2 tours)',
    recommendedTerrain: 'beach_smooth',
    laps: 2,
    spawn: { x: 18, z: 134, headingRad: 0 },
    marks: [
      { id: 'start', label: 'Ligne Départ / Arrivée ISRR', x: 18, z: 112, radiusM: 14, kind: 'start' },
      {
        id: 'm1',
        label: 'Marque 1 Nord-Est (Zone Orange)',
        x: 24,
        z: -135,
        radiusM: 15,
        kind: 'bouee',
        orangeZone: { imDistM: 24, omDistM: 34, widthM: 32, roundingSide: 'right' },
      },
      {
        id: 'm2',
        label: 'Marque 2 Bas de Plage (Zone Orange)',
        x: -36,
        z: -95,
        radiusM: 15,
        kind: 'bouee',
        orangeZone: { imDistM: 22, omDistM: 32, widthM: 30, roundingSide: 'right' },
      },
      {
        id: 'm3',
        label: 'Marque 3 Sud (Zone Orange)',
        x: -28,
        z: 130,
        radiusM: 15,
        kind: 'bouee',
        orangeZone: { imDistM: 24, omDistM: 34, widthM: 32, roundingSide: 'right' },
      },
    ],
  },
];

/**
 * Computes the official ISRR-2019 Art. 3.7 right-trapezoid Orange Zone geometry
 * around a turning mark (TM) from the course's previous mark approach axis.
 * Shared single source of truth for 3D scene rendering, minimap radar, and live referee.
 */
export function computeOrangeZoneGeometry(
  marks: CourseMark[],
  markIndex: number,
): OrangeZoneGeometry | null {
  const tm = marks[markIndex];
  if (!tm || !tm.orangeZone) return null;
  const spec = tm.orangeZone;

  const prevIdx = (markIndex - 1 + marks.length) % marks.length;
  const prev = marks[prevIdx];
  let dx = prev ? tm.x - prev.x : 0;
  let dz = prev ? tm.z - prev.z : -1;
  const len = Math.hypot(dx, dz);
  if (len < 1e-3) {
    dx = 0;
    dz = -1;
  } else {
    dx /= len;
    dz /= len;
  }

  // Right of approach vector in world (X=East, Z=South): (-dz, dx); Left: (dz, -dx)
  const nx = spec.roundingSide === 'right' ? -dz : dz;
  const nz = spec.roundingSide === 'right' ? dx : -dx;

  const imDist = Math.max(20, spec.imDistM);
  const omDist = Math.max(30, spec.omDistM);
  const outerW = Math.max(18, spec.widthM);
  const entryW = outerW * 0.78;

  const im = { x: tm.x - dx * imDist, z: tm.z - dz * imDist };
  const om = { x: tm.x + dx * omDist, z: tm.z + dz * omDist };
  const outerOm = { x: om.x + nx * outerW, z: om.z + nz * outerW };
  const outerIm = { x: im.x + nx * entryW, z: im.z + nz * entryW };

  return {
    markId: tm.id,
    markLabel: tm.label,
    tm: { x: tm.x, z: tm.z },
    im,
    om,
    outerOm,
    outerIm,
    approachDir: { x: dx, z: dz },
    outwardNormal: { x: nx, z: nz },
    polygon: [im, om, outerOm, outerIm],
  };
}

export const OBJECTIVE_LABELS: Record<SessionObjective, string> = {
  demarrage_arret: 'Démarrage & Arrêt en zone de sécurité',
  virements: 'Virements de bord (virages au vent)',
  empannages: 'Empannages progressifs (sous le vent)',
  vitesse_reglage: 'Gestion de la vitesse & bordage/choqué',
  louvoyage: 'Remontée au vent & louvoyage',
};

export const EVAL_CRITERIA: Array<{ id: EvalCriterionId; label: string; hint: string }> = [
  {
    id: 'SAFETY_STOP_ZONE',
    label: "Zone d'arrêt face au vent",
    hint: '4 fanions sur sable dur dégagé, axés face au vent.',
  },
  {
    id: 'RIG_SUITABILITY',
    label: 'Choix matériel / voile',
    hint: 'Surface adaptée au vent et au niveau FFCV du groupe.',
  },
  {
    id: 'COURSE_TRAJECTORY',
    label: 'Implantation parcours',
    hint: 'Plots hors bâches, hors sable mou et loin des rochers.',
  },
  {
    id: 'BRIEFING_DELIVERY',
    label: 'Consignes & sécurité',
    hint: 'Règles d’arrêt, priorités et gestion d’écoute expliquées.',
  },
  {
    id: 'PEDESTRIAN_PLACEMENT',
    label: 'Placement piéton moniteur',
    hint: 'Positionné en sécurité avec vue globale sur la flotte.',
  },
];

export const DEFAULT_INSTRUCTOR_SESSION: InstructorSession = {
  diploma: 'CQP',
  studentCount: 6,
  ffcvLevel: 1,
  objective: 'demarrage_arret',
  stopZone: {
    x: 16,
    z: 35,
    headingDeg: 270,
  },
  customMarks: [
    { id: 'p1', label: 'Plot Nord', x: 8, z: -75, radiusM: 10, kind: 'plot' },
    { id: 'p2', label: 'Plot Sud', x: 10, z: 115, radiusM: 10, kind: 'plot' },
  ],
  evaluation: {
    SAFETY_STOP_ZONE: 'ACQUIS',
    RIG_SUITABILITY: 'ACQUIS',
    COURSE_TRAJECTORY: 'A_AJUSTER',
    BRIEFING_DELIVERY: 'ACQUIS',
    PEDESTRIAN_PLACEMENT: 'A_AJUSTER',
  },
};

function shortestAngleDiffDeg(a: number, b: number): number {
  let d = ((a - b + 540) % 360) - 180;
  if (d < -180) d += 360;
  return Math.abs(d);
}

export function validateInstructorSession(
  session: InstructorSession,
  windSpeedKts: number,
  windFromDeg: number,
  sailAreaM2: number,
  terrainId: TerrainId = 'beach_baches',
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (session.diploma === 'CQP') {
    if (session.studentCount > 8) {
      issues.push({
        severity: 'error',
        message: `Cadre CQP dépassé : ${session.studentCount} chars (max 8 chars par moniteur).`,
      });
    }
    if (windSpeedKts > 27) {
      issues.push({
        severity: 'error',
        message: `Vent ${Math.round(windSpeedKts)} nds supérieur à la limite CQP (6 Beaufort / 27 nds).`,
      });
    }
    if (session.ffcvLevel > 3) {
      issues.push({
        severity: 'error',
        message: `Niveau FFCV ${session.ffcvLevel} hors prérogatives CQP (max niveau 3).`,
      });
    }
  } else if (session.studentCount > 12) {
    issues.push({
      severity: 'error',
      message: `Plafond BPJEPS dépassé : ${session.studentCount} chars (max 12 chars encadrés).`,
    });
  }

  const angleError = shortestAngleDiffDeg(session.stopZone.headingDeg, windFromDeg);
  if (angleError > 30) {
    issues.push({
      severity: 'error',
      message: `Zone d'arrêt mal orientée (${Math.round(angleError)}° d'écart face au vent).`,
    });
  } else if (angleError > 15) {
    issues.push({
      severity: 'warning',
      message: `Zone d'arrêt légèrement désaxée du vent (${Math.round(angleError)}°).`,
    });
  }

  const szSurf = getSurfaceAt(session.stopZone.x, session.stopZone.z, terrainId);
  if (szSurf.surface === 'bache' || szSurf.surface === 'mer') {
    issues.push({
      severity: 'error',
      message: `Zone d'arrêt placée dans l'eau (${Math.round(szSurf.waterDepthM * 100)} cm).`,
    });
  } else if (szSurf.surface === 'sable_mou' || szSurf.surface === 'herbe') {
    issues.push({
      severity: 'warning',
      message: `Zone d'arrêt sur sol freinant (${szSurf.surface === 'herbe' ? 'herbe' : 'sable mou'}).`,
    });
  }

  if (session.customMarks.length === 0) {
    issues.push({
      severity: 'warning',
      message: `Aucun plot pédagogique posé sur le terrain.`,
    });
  } else {
    for (const mark of session.customMarks) {
      const mSurf = getSurfaceAt(mark.x, mark.z, terrainId);
      if (mSurf.surface === 'bache' || mSurf.surface === 'mer') {
        issues.push({
          severity: 'error',
          message: `${mark.label} situé dans une bâche d'eau (${Math.round(mSurf.waterDepthM * 100)} cm).`,
        });
      } else if (mSurf.surface === 'sable_mou') {
        issues.push({
          severity: 'warning',
          message: `${mark.label} sur sable mou en haut de plage.`,
        });
      }
      if (terrainId !== 'karting') {
        for (const rock of ROCK_OBSTACLES) {
          const dist = Math.hypot(mark.x - rock.x, mark.z - rock.z);
          if (dist < rock.radiusM + 6) {
            issues.push({
              severity: 'error',
              message: `${mark.label} trop proche d'un obstacle rocheux.`,
            });
          }
        }
      }
    }
  }

  if (windSpeedKts >= 20 && sailAreaM2 > 5.0 && session.ffcvLevel <= 2) {
    issues.push({
      severity: 'warning',
      message: `Voile ${sailAreaM2.toFixed(1)} m² surtoilée pour ${Math.round(windSpeedKts)} nds en Niv. ${session.ffcvLevel}.`,
    });
  }

  if (issues.length === 0) {
    issues.push({
      severity: 'ok',
      message: `Séance conforme au cadre ${session.diploma} FFCV · Zone d'arrêt face au vent et zone de roulage dégagée.`,
    });
  }

  return issues;
}
