import type { CameraMode, CourseMark } from './types';

export interface NoviceDemoStepSpec {
  id:
    | 'wind'
    | 'travers'
    | 'start_open'
    | 'accelerate'
    | 'empannage'
    | 'stop_upwind'
    | 'finale';
  index: number;
  title: string;
  shortLabel: string;
  caption: string;
  voiceText: string;
  tip: string;
  camera: CameraMode;
  minDurationSec: number;
  maxDurationSec: number;
  highlightControl: 'none' | 'sheet_open' | 'sheet_pull' | 'gybe' | 'stop_wind';
}

export const NOVICE_WIND_KTS = 15;
export const NOVICE_WIND_FROM_DEG = 270; // Cross-shore West wind (Ocean -> Dunes)

export const NOVICE_START_POSE = {
  x: 6,
  z: 74,
  headingRad: 0, // Facing North -> exact 90° Travers to West wind!
};

export const NOVICE_COURSE_MARKS: CourseMark[] = [
  {
    id: 'novice_start',
    label: 'Départ / Arrêt',
    x: 6,
    z: 74,
    radiusM: 13,
    kind: 'start',
  },
  {
    id: 'novice_gybe',
    label: 'Bouée Empannage',
    x: 6,
    z: -72,
    radiusM: 12,
    kind: 'bouee',
  },
];

export const NOVICE_DEMO_STEPS: NoviceDemoStepSpec[] = [
  {
    id: 'wind',
    index: 0,
    title: '1. Lire le vent sur la plage',
    shortLabel: 'Le vent',
    caption:
      'Le char à voile fonctionne avec le vent. Les flux bleus sur la plage et la girouette en haut montrent d’où il vient, et les 3 repères sur la voile indiquent si elle est bien réglée.',
    voiceText:
      'Bienvenue au Char à Voile du Bout du Monde ! Le char à voile fonctionne uniquement avec le vent. Sur la plage, les flux bleus et la girouette en haut te montrent d’où vient le vent, et sur la voile, trois petits repères changent de couleur pour t’aider à la régler : bleu ciel si elle faseye, vert quand c’est parfait, et orange si elle est trop bordée.',
    tip: 'Sur la voile : Bleu ciel = faseye (border) · Vert = optimal · Orange = trop bordée (choquer)',
    camera: 'dessus',
    minDurationSec: 8.5,
    maxDurationSec: 14.5,
    highlightControl: 'none',
  },
  {
    id: 'travers',
    index: 1,
    title: '2. Avancer travers au vent',
    shortLabel: 'Travers',
    caption:
      'Le char à voile avance travers, perpendiculaire au vent : c’est l’allure la plus simple et la plus stable.',
    voiceText:
      'Le char à voile avance travers, perpendiculaire au vent. C’est l’allure la plus simple et la plus stable pour bien débuter.',
    tip: 'Le vent souffle de la mer vers la dune : le char file droit devant, à 90° du vent.',
    camera: 'haute',
    minDurationSec: 6.5,
    maxDurationSec: 10.5,
    highlightControl: 'none',
  },
  {
    id: 'start_open',
    index: 2,
    title: '3. Démarrer voile ouverte',
    shortLabel: 'Départ',
    caption:
      'Démarre avec une voile assez ouverte, l’écoute (la corde) assez relâchée pour lancer le char en douceur.',
    voiceText:
      'Tu dois démarrer avec une voile assez ouverte, l’écoute — la corde — assez relâchée. Regarde les trois flèches vertes sur la voile : le char s’élance en douceur.',
    tip: 'Écoute relâchée (~25-35 %) au démarrage pour que les 3 flèches sur la voile passent au vert.',
    camera: 'char',
    minDurationSec: 7.5,
    maxDurationSec: 11.5,
    highlightControl: 'sheet_open',
  },
  {
    id: 'accelerate',
    index: 3,
    title: '4. Border pour accélérer',
    shortLabel: 'Border',
    caption:
      'Le char prend de la vitesse : viens border (tirer) progressivement sur ton écoute pour qu’il accélère.',
    voiceText:
      'Ton char à voile prend de la vitesse ! Au fur et à mesure, viens border — c’est-à-dire tirer progressivement sur ton écoute — pour garder les trois flèches sur la voile bien vertes et accélérer.',
    tip: 'Plus tu accélères, plus le vent arrive de l’avant : tire sur l’écoute pour garder les flèches vertes.',
    camera: 'char',
    minDurationSec: 7.5,
    maxDurationSec: 11.5,
    highlightControl: 'sheet_pull',
  },
  {
    id: 'empannage',
    index: 4,
    title: '5. Premier virage : l’Empannage',
    shortLabel: 'Empannage',
    caption:
      'Tourne avec le vent dans le dos, en courbe douce (jamais trop brusque), en relâchant légèrement l’écoute en milieu de virage, puis repasse travers vers le départ.',
    voiceText:
      'Lors de ton premier virage, tu vas tourner avec le vent dans le dos : c’est l’empannage. Ton virage ne doit pas être trop court ni trop brusque, et ton écoute doit être légèrement relâchée en milieu de virage. Termine ton virage en repassant travers au vent vers ton point de départ.',
    tip: 'Courbe large vent dans le dos + écoute légèrement choquée au passage de la bôme.',
    camera: 'haute',
    minDurationSec: 11.5,
    maxDurationSec: 17.5,
    highlightControl: 'gybe',
  },
  {
    id: 'stop_upwind',
    index: 5,
    title: '6. S’arrêter face au vent',
    shortLabel: 'Arrêt',
    caption:
      'De retour au départ, tourne sec face au vent et relâche complètement ton écoute en fin de virage.',
    voiceText:
      'Lorsque tu arrives de nouveau au départ, tourne sec face au vent et relâche ton écoute en fin de virage. La voile se vide et le char s’arrête en toute sécurité.',
    tip: 'Virage franc face aux flèches de vent + écoute relâchée à 0 %.',
    camera: 'haute',
    minDurationSec: 8.5,
    maxDurationSec: 13.5,
    highlightControl: 'stop_wind',
  },
  {
    id: 'finale',
    index: 6,
    title: 'Premier tour virtuel réussi !',
    shortLabel: 'À toi !',
    caption:
      'Ça y est, tu as effectué ton premier tour de char à voile virtuel ! Maintenant, à toi d’essayer — et on t’attend sur la plage pour les vraies sensations !',
    voiceText:
      'Ça y est, tu as effectué ton premier tour de char à voile virtuel ! Maintenant, essaie à ton tour avec les deux commandes, et on t’attend sur la plage de Lestrevet pour les vraies sensations !',
    tip: 'Seulement 2 commandes : Direction (gauche / droite) et Écoute (relâcher / tirer).',
    camera: 'char',
    minDurationSec: 7.0,
    maxDurationSec: 12.0,
    highlightControl: 'none',
  },
];

export type NoviceActivityId =
  | 'clean_start'
  | 'first_lap'
  | 'gust_reflex'
  | 'parking_garage'
  | 'upwind_tack'
  | 'smooth_gybe'
  | 'apparent_wind'
  | 'two_wheels'
  | 'wind_lab'
  | 'right_of_way'
  | 'beach_hazards'
  | 'final_course';

export type NovicePracticeStageId =
  | 'start_open'
  | 'sheet_accel'
  | 'gybe_return'
  | 'stop_upwind'
  | 'completed';

export interface NovicePracticeStageSpec {
  id: NovicePracticeStageId;
  stepNumber: number;
  title: string;
  instruction: string;
  voiceHint: string;
}

export const NOVICE_PRACTICE_STAGES: Record<NovicePracticeStageId, NovicePracticeStageSpec> = {
  start_open: {
    id: 'start_open',
    stepNumber: 1,
    title: '1. Démarre voile ouverte',
    instruction: 'Garde le char droit (travers au vent) et place l’écoute vers 25–40 % pour t’élancer.',
    voiceHint: 'À toi de jouer ! Garde la voile ouverte, écoute relâchée autour de 30 pour cent, pour démarrer tout en douceur.',
  },
  sheet_accel: {
    id: 'sheet_accel',
    stepNumber: 2,
    title: '2. Borde pour accélérer',
    instruction: 'Tire progressivement l’écoute vers le bas (Border) jusqu’à 65–80 % pour prendre de la vitesse !',
    voiceHint: 'Super départ ! Maintenant, tire progressivement sur l’écoute pour garder les flèches vertes et accélérer.',
  },
  gybe_return: {
    id: 'gybe_return',
    stepNumber: 3,
    title: '3. Empanne vers la bouée',
    instruction:
      'À la bouée, tourne doucement à droite (vent dans le dos) en relâchant un peu l’écoute, puis reviens travers vers le départ.',
    voiceHint: 'Bien joué ! À la bouée, fais un virage large vers la droite avec le vent dans le dos, en relâchant légèrement l’écoute, puis reviens vers le départ.',
  },
  stop_upwind: {
    id: 'stop_upwind',
    stepNumber: 4,
    title: '4. Arrête-toi face au vent',
    instruction:
      'De retour près du départ, tourne sec vers la mer (face au vent) et relâche l’écoute tout en haut (Choquer 0 %).',
    voiceHint: 'Parfait, tu reviens au départ ! Tourne sec face au vent vers la mer et relâche complètement l’écoute pour t’arrêter.',
  },
  completed: {
    id: 'completed',
    stepNumber: 5,
    title: 'Premier tour virtuel réussi !',
    instruction:
      'Bravo ! Tu maîtrises les bases : travers, border, empannage et arrêt face au vent. On t’attend sur la plage de Lestrevet !',
    voiceHint: 'Bravo ! Ça y est, tu as effectué ton premier tour de char à voile virtuel ! Maintenant, on t’attend sur la plage pour les vraies sensations !',
  },
};

export type NoviceGustStageId = 'build_speed' | 'gust_alert' | 'saved' | 'capsized';

export interface NoviceDrillStageSpec {
  title: string;
  instruction: string;
  voiceHint: string;
}

export const NOVICE_GUST_STAGES: Record<NoviceGustStageId, NoviceDrillStageSpec> = {
  build_speed: {
    title: 'Atelier Rafale · 1. Prends de la vitesse',
    instruction:
      'Avance droit travers au vent et borde ton écoute vers 70–85 %. Une rafale va bientôt arriver…',
    voiceHint:
      'Atelier sécurité : le réflexe rafale ! Avance travers au vent et borde ton écoute pour accélérer. Tiens-toi prêt à relâcher la corde dès que la roue arrière décolle.',
  },
  gust_alert: {
    title: 'RAFALE ! Relâche l’écoute maintenant !',
    instruction:
      'La roue arrière lève ! Remonte immédiatement l’écoute vers le haut (Relâcher 0 %) pour reposer le char.',
    voiceHint:
      'Attention, rafale ! La roue lève ! Relâche tout de suite ton écoute pour vider la voile et reposer la roue !',
  },
  saved: {
    title: 'Super réflexe sécurité !',
    instruction:
      'Tu as relâché l’écoute au bon moment : la voile s’est vidée et la roue s’est reposée en douceur.',
    voiceHint:
      'Excellent réflexe ! En lâchant l’écoute, tu as vidé la voile et reposé la roue en toute sécurité. C’est exactement le bon geste sur la plage !',
  },
  capsized: {
    title: 'Oups, tu es resté accroché à l’écoute !',
    instruction:
      'En rafale, ne te crispe jamais sur la corde : relâche l’écoute vers 0 % dès que le char penche.',
    voiceHint:
      'Oups, tu es resté accroché à l’écoute ! Sur la plage, dès que la roue lève, on relâche aussitôt la corde. Allez, on réessaie !',
  },
};

export type NoviceTwoWheelsStageId = 'build_lift' | 'balancing' | 'validated' | 'capsized';

export const NOVICE_TWO_WHEELS_TARGET_SEC = 4.0;

export const NOVICE_TWO_WHEELS_STAGES: Record<NoviceTwoWheelsStageId, NoviceDrillStageSpec> = {
  build_lift: {
    title: 'Atelier 2 Roues · 1. Décolle la roue au vent',
    instruction:
      'Garde le cap droit travers au vent (20 nds) et borde progressivement ton écoute vers 75–90 % jusqu’à sentir la roue arrière se lever.',
    voiceHint:
      'Atelier équilibre sur deux roues ! Avance droit travers au vent et borde progressivement ton écoute pour faire décoller doucement la roue arrière du côté du vent.',
  },
  balancing: {
    title: 'Équilibre en cours · Dose finement l’écoute !',
    instruction:
      'Tiens la roue levée entre 7° et 30° pendant 4 secondes : choque légèrement si le char monte trop, re-borde un peu s’il redescend.',
    voiceHint:
      'Super, la roue est en l’air ! Maintiens l’équilibre quatre secondes en dosant finement ton écoute : choque un tout petit peu si ça monte trop.',
  },
  validated: {
    title: 'Équilibre sur deux roues validé !',
    instruction:
      'Superbe toucher d’écoute ! Tu as maintenu la roue au vent en suspension pendant 4 secondes sans chavirer.',
    voiceHint:
      'Bravo ! Quatre secondes d’équilibre parfait sur deux roues ! Tu maîtrises le dosage fin de l’écoute comme un vrai pilote.',
  },
  capsized: {
    title: 'Trop incliné : il fallait choquer un peu plus tôt !',
    instruction:
      'Au-delà de 28°, relâche aussitôt l’écoute de 10–15 % pour stopper la montée sans tout lâcher. On réessaie !',
    voiceHint:
      'Oups, le char a basculé ! Dès que tu dépasses trente degrés, choque un peu ton écoute pour stabiliser la roue en l’air. Allez, on réessaie !',
  },
};

export type NoviceParkingStageId = 'approach' | 'brake_in_box' | 'parked';

export const NOVICE_PARKING_ZONE = {
  x: 6,
  z: -24,
  headingDeg: 270, // Face au vent d'Ouest (mer)
  halfWidthM: 10.5, // Tolérance X confortable dans le garage (plots à ±7 m, nez du char à l'intérieur)
  halfLengthM: 12.0, // Tolérance Z confortable dans le garage
};

export const NOVICE_PARKING_STAGES: Record<NoviceParkingStageId, NoviceDrillStageSpec> = {
  approach: {
    title: 'Atelier Garage · 1. Vise les 4 plots devant toi',
    instruction:
      'Avance travers au vent vers le rectangle vert entre les 4 plots. Anticipe ton élan avant d’arriver !',
    voiceHint:
      'Atelier arrêt au parking ! Avance travers au vent vers le garage délimité par les quatre plots devant toi, puis prépare-toi à tourner sec face au vent pour t’arrêter à l’intérieur.',
  },
  brake_in_box: {
    title: 'Atelier Garage · 2. Tourne face au vent & choque !',
    instruction:
      'Tu arrives dans le garage ! Tourne sec à gauche (face à la mer) et relâche l’écoute à 0 % pour t’immobiliser entre les plots.',
    voiceHint:
      'Tu arrives au garage ! Tourne sec à gauche face au vent et relâche complètement ton écoute pour t’arrêter entre les quatre plots !',
  },
  parked: {
    title: 'Arrêt parfait dans le garage !',
    instruction:
      'Char immobilisé entre les 4 plots, nez face au vent et écoute relâchée : validation moniteur 100 % !',
    voiceHint:
      'Bravo ! Arrêt parfait en plein dans le garage, face au vent et écoute relâchée. Tu es prêt pour ta vraie séance sur la plage de Lestrevet !',
  },
};

export const NOVICE_FINAL_COURSE_LAPS = 2;

export const NOVICE_FINAL_COURSE_START_POSE = {
  x: 10,
  z: 68,
  headingRad: -0.22, // Aimed smoothly toward Buoy 1 (Près · Mer)
};

export const NOVICE_FINAL_COURSE_MARKS: CourseMark[] = [
  {
    id: 'final_start',
    label: 'Bouée 3 · Passage / Arrivée',
    x: 10,
    z: 68,
    radiusM: 15,
    kind: 'start',
  },
  {
    id: 'final_b1',
    label: 'Bouée 1 · Près (Mer)',
    x: -24,
    z: -46,
    radiusM: 14,
    kind: 'bouee',
  },
  {
    id: 'final_b2',
    label: 'Bouée 2 · Largue (Dune)',
    x: 34,
    z: 8,
    radiusM: 14,
    kind: 'bouee',
  },
];

export type NoviceFinalCourseStageId = 'running' | 'completed';

export interface NoviceFinalCourseHudState {
  stage: NoviceFinalCourseStageId;
  lap: number;
  totalLaps: number;
  targetMarkIdx: number;
  targetLabel: string;
  legTip: string;
  distM: number;
  elapsedSec: number;
  turnCue: 'left' | 'straight' | 'right';
}

export const NOVICE_FINAL_COURSE_LEG_TIPS: Record<number, string> = {
  1: 'Bord au près vers la mer : borde bien ton écoute (~75 %) en gardant les flèches vertes.',
  2: 'Bord au largue vers la dune : contourne large et choque légèrement ton écoute (~45 %).',
  0: 'Retour vers la porte Départ / Arrivée : re-borde progressivement et vise entre les deux mâts.',
};

// =========================================================================
// NEW ATELIER 02: DÉPART PROPRE DEPUIS L'ARRÊT (clean_start)
// =========================================================================
export type NoviceCleanStartStageId = 'release_and_bear_away' | 'trim_and_accel' | 'completed';

export const NOVICE_CLEAN_START_STAGES: Record<NoviceCleanStartStageId, NoviceDrillStageSpec> = {
  release_and_bear_away: {
    title: 'Départ propre · 1. Relâche & abats !',
    instruction:
      'Tu es arrêté face au vent : garde l’écoute relâchée (< 30 %) et tourne à droite (abattre vers le travers) sans bloquer la voile.',
    voiceHint:
      'Atelier départ propre ! Tu es arrêté face au vent. Ne tire surtout pas sur l’écoute : relâche la corde et tourne doucement à droite pour sortir de la zone morte.',
  },
  trim_and_accel: {
    title: 'Départ propre · 2. Borde progressivement !',
    instruction:
      'Le char roule ! Tire maintenant ton écoute en douceur (45–80 %) pour franchir 18 km/h sans faire décrocher la voile.',
    voiceHint:
      'Parfait, le char avance ! Maintenant borde progressivement ton écoute pour prendre de la vitesse en douceur.',
  },
  completed: {
    title: 'Départ propre validé !',
    instruction:
      'Tu as abattu voile ouverte puis bordé avec l’élan : c’est exactement le geste pour démarrer sans jamais bloquer sa voile.',
    voiceHint:
      'Bravo ! Départ super propre : voile ouverte pour lancer le char, puis écoute bordée en douceur avec la vitesse.',
  },
};

// =========================================================================
// NEW ATELIER 06: REMONTER AU VENT EN LOUVOYAGE (upwind_tack)
// =========================================================================
export type NoviceUpwindTackStageId = 'first_board' | 'after_tack' | 'completed';

export const NOVICE_UPWIND_START_POSE = {
  x: 34,
  z: 42,
  headingRad: -0.78, // Close-hauled North-West on starboard tack (wind from West 270°)
};

export const NOVICE_UPWIND_MARK: CourseMark = {
  id: 'upwind_goal',
  label: 'Bouée au vent (Face au vent)',
  x: -46,
  z: 42,
  radiusM: 15,
  kind: 'bouee',
};

export const NOVICE_UPWIND_TACK_STAGES: Record<NoviceUpwindTackStageId, NoviceDrillStageSpec> = {
  first_board: {
    title: 'Louvoyage · 1. Tire un 1er bord au près',
    instruction:
      'La bouée verte est exactement face au vent (zone morte) ! Avance en diagonale au près (voile bordée ~75 %) puis vire de bord face au vent.',
    voiceHint:
      'La bouée verte est juste face au vent : impossible d’y aller tout droit ! Tire un premier bord en diagonale au près, puis vire de bord pour rejoindre la bouée.',
  },
  after_tack: {
    title: 'Louvoyage · 2. Super virement ! Rejoins la bouée',
    instruction:
      'Virement réussi ! Garde le près sur ce nouveau bord (ou vire encore si besoin) pour toucher la bouée verte face au vent.',
    voiceHint:
      'Super virement de bord ! Continue au près sur ce bord pour aller valider la bouée verte au vent.',
  },
  completed: {
    title: 'Remontée au vent réussie !',
    instruction:
      'Tu sais désormais remonter vers un objectif face au vent en tirant des bords au près sans rester coincé en zone morte.',
    voiceHint:
      'Bravo ! Tu as remonté au vent en louvoyant proprement pour atteindre la bouée. Super maîtrise du près !',
  },
};

// =========================================================================
// NEW ATELIER 07: EMPANNAGES EN DOUCEUR — 3 EMPANNAGES GUIDÉS (smooth_gybe)
// =========================================================================
export type NoviceSmoothGybeStageId =
  | 'approach_broad'
  | 'gybe_through'
  | 'stabilize_exit'
  | 'completed'
  | 'capsized';

export const NOVICE_SMOOTH_GYBE_TOTAL = 3;

export interface SmoothGybeHudState {
  completedCount: number;
  totalCount: number;
  turnSide: 'right' | 'left';
  distToBuoyM: number;
  sheetOk: boolean;
  wrongWayTack: boolean;
  buoyLabel: string;
}

export const NOVICE_SMOOTH_GYBE_START = {
  x: -12,
  z: 32,
  headingRad: 0, // Sailing North (Travers bâbord, West wind from left) toward Buoy 1
};

// Two real buoys 84 m apart along the beach corridor:
// Gybe 1 (North buoy, turn RIGHT toward dune -> South),
// Gybe 2 (South buoy, turn LEFT toward dune -> North),
// Gybe 3 (North buoy, turn RIGHT toward dune -> South).
export const NOVICE_SMOOTH_GYBE_MARKS: CourseMark[] = [
  {
    id: 'gybe_north',
    label: 'Bouée Nord (→ Droite)',
    x: -10,
    z: -42,
    radiusM: 5.5,
    kind: 'bouee',
  },
  {
    id: 'gybe_south',
    label: 'Bouée Sud (← Gauche)',
    x: -10,
    z: 42,
    radiusM: 5.5,
    kind: 'bouee',
  },
];

export const NOVICE_SMOOTH_GYBE_STAGES: Record<NoviceSmoothGybeStageId, NoviceDrillStageSpec> = {
  approach_broad: {
    title: 'Empannage · 1. Prends de l’élan vers la bouée',
    instruction:
      'Garde de l’élan au travers (≥ 14 km/h) vers la bouée active et prépare-toi à contourner côté dune (dos au vent).',
    voiceHint:
      'Atelier trois empannages guidés ! Prends de l’élan vers la bouée nord devant toi, puis tu contourneras large à droite côté dune en accompagnant ton écoute.',
  },
  gybe_through: {
    title: 'Empannage · 2. Choque un peu & tourne dos au vent',
    instruction:
      'Relâche légèrement l’écoute (≤ 58 %) et fais une courbe ample côté dune pour passer vent dans le dos sans à-coup.',
    voiceHint:
      'À l’approche de la bouée, choque légèrement ton écoute et tourne large côté dune pour passer dos au vent tout en douceur.',
  },
  stabilize_exit: {
    title: 'Empannage · 3. Reviens au travers & relance',
    instruction:
      'La bôme est passée ! Redresse progressivement vers le nouveau bord au travers puis reborde doucement pour relancer.',
    voiceHint:
      'Parfait, la bôme est passée ! Redresse tranquillement sur le nouveau bord et reborde en douceur pour valider l’empannage.',
  },
  completed: {
    title: '3 empannages en douceur validés !',
    instruction:
      'Tu as enchaîné 3 empannages complets à droite et à gauche autour des bouées, écoute accompagnée et char parfaitement stable.',
    voiceHint:
      'Bravo ! Trois empannages impeccables des deux côtés, courbes larges et aucun coup de bôme brutal. Très belle maîtrise !',
  },
  capsized: {
    title: 'Empannage trop brusque !',
    instruction:
      'Choque davantage ton écoute avant de tourner et élargis ta courbe côté dune pour éviter que le char bascule.',
    voiceHint:
      'Oups, virage un peu sec ! Choque ton écoute un peu plus tôt et prends une courbe plus large. On réessaie !',
  },
};

// =========================================================================
// NEW ATELIER 08: MAÎTRISER LE VENT APPARENT (apparent_wind)
// =========================================================================
export type NoviceApparentWindStageId = 'trim_green' | 'completed';
export const NOVICE_APPARENT_WIND_TARGET_SEC = 6.0;

export const NOVICE_APPARENT_WIND_STAGES: Record<NoviceApparentWindStageId, NoviceDrillStageSpec> = {
  trim_green: {
    title: 'Vent apparent · Garde les flèches vertes (6 s)',
    instruction:
      'Accélère au-dessus de 18 km/h et borde progressivement au fur et à mesure que la vitesse monte pour garder l’écoulement dans le VERT.',
    voiceHint:
      'Atelier vent apparent ! Plus tu accélères, plus le vent apparent vient de devant. Borde millimètre par millimètre pour garder les flèches de la voile vertes pendant six secondes.',
  },
  completed: {
    title: 'Réglage du vent apparent validé !',
    instruction:
      '6 secondes d’écoulement optimal en pleine vitesse : tu sais suivre la rotation du vent apparent sans jamais sur-border.',
    voiceHint:
      'Bravo ! Six secondes d’écoulement parfait ! Tu as compris comment le vent apparent refuse avec la vitesse et comment suivre avec ton écoute.',
  },
};

// =========================================================================
// NEW ATELIER 11: PRIORITÉS & CROISEMENTS PLAGE (right_of_way)
// =========================================================================
export type NoviceRightOfWayStageId = 'navigate_traffic' | 'near_miss' | 'completed';

export const NOVICE_RIGHT_OF_WAY_START = {
  x: 6,
  z: 78,
  headingRad: 0, // Sailing North (port tack with West wind = NON-prioritaire!)
};

export const NOVICE_RIGHT_OF_WAY_GOAL: CourseMark = {
  id: 'row_goal',
  label: 'Porte d’arrivée · Croisements validés',
  x: 6,
  z: -86,
  radiusM: 16,
  kind: 'start',
};

export const NOVICE_RIGHT_OF_WAY_STAGES: Record<NoviceRightOfWayStageId, NoviceDrillStageSpec> = {
  navigate_traffic: {
    title: 'Priorités · Laisse passer tribord & garde ta marge',
    instruction:
      'Rejoins la porte verte au bout en gardant > 10 m d’écart : le char rouge arrive tribord amure (prioritaire), passe derrière lui puis double le char lent au large.',
    voiceHint:
      'Atelier priorités sur la plage ! Tu roules bâbord amure : laisse passer le char rouge qui arrive en sens inverse tribord amure, puis double le char jaune en gardant une bonne marge.',
  },
  near_miss: {
    title: 'Trop près d’un autre char !',
    instruction:
      'Garde toujours au moins 10 mètres de marge de sécurité autour des autres chars et passe derrière le prioritaire. On réessaie !',
    voiceHint:
      'Attention, tu es passé trop près d’un autre char ! Sur la plage, on anticipe tôt et on garde une grande marge de sécurité. On recommence !',
  },
  completed: {
    title: 'Croisements & priorités maîtrisés !',
    instruction:
      'Priorité tribord respectée et dépassement au large sans frôler personne : comportement exemplaire sur la plage.',
    voiceHint:
      'Bravo ! Tu as respecté la priorité et gardé de belles marges de sécurité avec tous les autres chars.',
  },
};

// =========================================================================
// NEW ATELIER 12: LECTURE DE PLAGE & OBSTACLES (beach_hazards)
// =========================================================================
export type NoviceBeachHazardsStageId = 'slalom_clean' | 'zone_fault' | 'completed';

export interface NoviceBeachHazardZone {
  id: string;
  kind: 'pedestrians' | 'water_pool' | 'soft_sand';
  label: string;
  x: number;
  z: number;
  radiusM: number;
}

export const NOVICE_BEACH_HAZARDS_START = {
  x: 6,
  z: 82,
  headingRad: 0,
};

export const NOVICE_BEACH_HAZARDS_GOAL: CourseMark = {
  id: 'hazards_goal',
  label: 'Arrivée · Plage lue sans faute',
  x: 8,
  z: -92,
  radiusM: 16,
  kind: 'start',
};

export const NOVICE_BEACH_HAZARD_ZONES: NoviceBeachHazardZone[] = [
  {
    id: 'hz_pedestrians',
    kind: 'pedestrians',
    label: 'Zone promeneurs (Éviter)',
    x: 6,
    z: 24,
    radiusM: 14,
  },
  {
    id: 'hz_water',
    kind: 'water_pool',
    label: 'Bâche d’eau (Contourner)',
    x: -14,
    z: -24,
    radiusM: 15,
  },
  {
    id: 'hz_soft_sand',
    kind: 'soft_sand',
    label: 'Sable mou · Dune (Freine)',
    x: 24,
    z: -48,
    radiusM: 16,
  },
];

export const NOVICE_BEACH_HAZARDS_STAGES: Record<NoviceBeachHazardsStageId, NoviceDrillStageSpec> = {
  slalom_clean: {
    title: 'Lecture de plage · Contourne les 3 zones',
    instruction:
      'Rejoins la porte verte au nord en évitant la zone promeneurs (rouge), la bâche d’eau (bleue) et le sable mou côté dune (ambre).',
    voiceHint:
      'Atelier lecture de plage ! Anticipe ton trajet pour contourner largement la zone des promeneurs, la bâche d’eau côté mer et la bande de sable mou près de la dune.',
  },
  zone_fault: {
    title: 'Attention : tu as traversé une zone à éviter !',
    instruction:
      'Sur la plage de Lestrevet, contourne toujours largement les promeneurs et les bâches d’eau. On reprend !',
    voiceHint:
      'Oups, tu es entré dans une zone à éviter ! Regarde loin devant pour anticiper tes courbes autour des promeneurs et des bâches d’eau.',
  },
  completed: {
    title: 'Lecture de plage validée !',
    instruction:
      'Tu as anticipé chaque obstacle et choisi le bon couloir de sable dur jusqu’à l’arrivée.',
    voiceHint:
      'Bravo ! Trajectoire super propre sur le sable dur en respectant toutes les zones de la plage.',
  },
};

function normalizeAngleRad(a: number): number {
  let out = a;
  while (out > Math.PI) out -= Math.PI * 2;
  while (out < -Math.PI) out += Math.PI * 2;
  return out;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export interface DemoAutopilotOutput {
  paused: boolean;
  steer: number;
  sheetTrim: number;
  shouldAdvance?: boolean;
}

/**
 * Computes real-physics steering & sheet trim for the live 3D Novice demonstration.
 * Every maneuver uses the genuine Seagull Ludic aerodynamic engine on Plage de Lestrevet.
 */
export function computeNoviceDemoAutopilot(params: {
  stepId: NoviceDemoStepSpec['id'];
  stepElapsedSec: number;
  x: number;
  z: number;
  headingRad: number;
  speedKmh: number;
}): DemoAutopilotOutput {
  const { stepId, stepElapsedSec, headingRad, speedKmh, z } = params;

  if (stepId === 'wind' || stepId === 'travers') {
    return {
      paused: true,
      steer: 0,
      sheetTrim: 0.3,
    };
  }

  if (stepId === 'start_open') {
    // Hold straight North (heading 0 = Travers) with open sail (~0.28 -> 0.36)
    const err = normalizeAngleRad(0 - headingRad);
    const steer = clamp(err * 1.4, -0.35, 0.35);
    const trim = clamp(0.26 + stepElapsedSec * 0.015, 0.26, 0.38);
    return {
      paused: false,
      steer,
      sheetTrim: trim,
    };
  }

  if (stepId === 'accelerate') {
    // Stay straight Travers North while progressively pulling the sheet in (0.38 -> 0.78)
    const err = normalizeAngleRad(0 - headingRad);
    const steer = clamp(err * 1.4, -0.35, 0.35);
    const t = clamp(stepElapsedSec / 5.2, 0, 1);
    const trim = 0.38 + t * 0.4;
    return {
      paused: false,
      steer,
      sheetTrim: trim,
    };
  }

  if (stepId === 'empannage') {
    // Textbook wide downwind empannage genuinely carving AROUND the actual buoy at (6, -72)!
    const buoy = NOVICE_COURSE_MARKS[1];
    const hDeg = (((headingRad * 180) / Math.PI) % 360 + 360) % 360;
    const isNearSouth = Math.abs(normalizeAngleRad(Math.PI - headingRad)) < 0.14;

    // Approach phase: hold a clean line just windward/west of the buoy (x ≈ buoy.x - 4.5) until reaching the buoy apex!
    const stillApproachingNorth = (hDeg < 28 || hDeg > 332) && z > buoy.z + 3.5;
    if (stillApproachingNorth) {
      const targetX = buoy.x - 4.8;
      const desiredHeading = clamp((targetX - params.x) * 0.045, -0.25, 0.25);
      const err = normalizeAngleRad(desiredHeading - headingRad);
      return {
        paused: false,
        steer: clamp(err * 1.4, -0.32, 0.32),
        sheetTrim: 0.72,
      };
    }

    if (!isNearSouth && (hDeg < 185 || hDeg > 330)) {
      // Wide controlled clockwise downwind arc around the North/East side of the buoy
      const progress = clamp((hDeg > 330 ? 0 : hDeg) / 180, 0, 1);
      // Smoothly ease sheet in the middle of the gybe (progress ~ 0.5 -> trim ~ 0.38) so boom swings softly!
      const midTurnBell = Math.sin(progress * Math.PI);
      const trim = 0.7 - midTurnBell * 0.32;
      const steer = progress > 0.8 ? 0.22 : 0.34;
      return {
        paused: false,
        steer,
        sheetTrim: trim,
      };
    }

    // Completed gybe: sail straight South (Math.PI) back toward Start at Travers
    const errSouth = normalizeAngleRad(Math.PI - headingRad);
    const steer = clamp(errSouth * 1.4, -0.38, 0.38);
    return {
      paused: false,
      steer,
      sheetTrim: 0.66,
    };
  }

  if (stepId === 'stop_upwind') {
    // Sail South briefly if still far from Start, then turn sharply RIGHT into the West wind (270° = -PI/2)
    // and release sheet completely to 0% at end of turn to stop briskly and safely!
    const targetUpwindRad = -Math.PI * 0.5; // 270° West = straight into the sea breeze
    const headingErr = normalizeAngleRad(targetUpwindRad - headingRad);
    const approachPhase = stepElapsedSec < 1.3 && z < 20;

    if (approachPhase) {
      const errSouth = normalizeAngleRad(Math.PI - headingRad);
      return {
        paused: false,
        steer: clamp(errSouth * 1.3, -0.4, 0.4),
        sheetTrim: 0.48,
      };
    }

    // Crisp sharp upwind turn + release sheet to 0% at end of turn
    const steer =
      speedKmh > 1.2 && Math.abs(headingErr) > 0.07
        ? clamp(headingErr * 2.6, -1, 1)
        : 0;
    const turnProgress = clamp(1 - Math.abs(headingErr) / (Math.PI * 0.5), 0, 1);
    const sheetTrim = turnProgress > 0.45 ? 0 : clamp(0.28 * (1 - turnProgress * 1.8), 0, 0.28);
    return {
      paused: false,
      steer,
      sheetTrim: speedKmh < 10 ? 0 : sheetTrim,
    };
  }

  // Finale: peacefully parked face au vent, sheet released
  return {
    paused: false,
    steer: 0,
    sheetTrim: 0,
  };
}

/**
 * Clean French Web Speech Synthesis narrator for the Novice Demo & Guided 1st Lap.
 * Works offline on PC, Android & iOS Safari with automatic fallback timer if TTS is unavailable.
 */
export class NoviceVoiceOver {
  private muted = false;
  private preferredVoice: SpeechSynthesisVoice | null = null;
  private activeToken = 0;
  private fallbackTimer = 0;
  private customClips: Record<string, string> = {};
  private activeAudio: HTMLAudioElement | null = null;

  constructor() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.pickFrenchVoice();
      try {
        window.speechSynthesis.addEventListener('voiceschanged', this.handleVoicesChanged);
      } catch {
        // Older Safari uses onvoiceschanged
        window.speechSynthesis.onvoiceschanged = this.handleVoicesChanged;
      }
    }
  }

  public setCustomClips(clips: Record<string, string>): void {
    this.customClips = { ...clips };
  }

  private handleVoicesChanged = (): void => {
    this.pickFrenchVoice();
  };

  private pickFrenchVoice(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return;

    const normLang = (lang: string): string => lang.toLowerCase().replace(/_/g, '-');
    const isCanadian = (v: SpeechSynthesisVoice): boolean => {
      const lang = normLang(v.lang);
      const name = v.name.toLowerCase();
      return (
        lang.startsWith('fr-ca') ||
        name.includes('canada') ||
        name.includes('québec') ||
        name.includes('quebec') ||
        name.includes('amélie') ||
        name.includes('amelie') ||
        name.includes('chantal')
      );
    };

    const allFrench = voices.filter((v) => normLang(v.lang).startsWith('fr'));
    if (allFrench.length === 0) return;

    // Strictly prefer France (fr-FR) voices — fixes Android reporting "fr_FR" with underscore
    // which previously fell back alphabetically to "fr-CA" (Québécois)!
    const franceVoices = allFrench.filter(
      (v) => normLang(v.lang).startsWith('fr-fr') && !isCanadian(v),
    );
    const pool =
      franceVoices.length > 0
        ? franceVoices
        : allFrench.filter((v) => !isCanadian(v));
    const candidates = pool.length > 0 ? pool : allFrench;

    // Prefer natural France voices (Google fr-FR, Apple Thomas/Audrey/Aurélie/Marie, Microsoft Denise/Henri/Rémy)
    const priorityNames = [
      'google français',
      'fr-fr-x-frd',
      'fr-fr-x-frc',
      'fr-fr-x-fra',
      'thomas',
      'audrey',
      'aurélie',
      'aurelie',
      'marie',
      'denise',
      'henri',
      'vivienne',
      'rémy',
      'remy',
      'hortense',
      'natural',
      'enhanced',
      'premium',
    ];
    for (const key of priorityNames) {
      const match = candidates.find((v) => v.name.toLowerCase().includes(key));
      if (match) {
        this.preferredVoice = match;
        return;
      }
    }

    const exactFrFr = candidates.find((v) => normLang(v.lang) === 'fr-fr');
    this.preferredVoice = exactFrFr ?? candidates[0];
  }

  public isSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stop();
    }
  }

  /**
   * Call synchronously inside a user tap/click handler so iOS Safari unlocks speechSynthesis.
   */
  public unlockOnGesture(): void {
    if (!this.isSupported()) return;
    try {
      this.pickFrenchVoice();
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
    } catch {
      // ignore
    }
  }

  public stop(): void {
    this.activeToken++;
    window.clearTimeout(this.fallbackTimer);
    if (this.activeAudio) {
      try {
        this.activeAudio.onended = null;
        this.activeAudio.onerror = null;
        this.activeAudio.pause();
        this.activeAudio.src = '';
      } catch {
        // ignore
      }
      this.activeAudio = null;
    }
    if (!this.isSupported()) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }

  public speak(
    text: string,
    opts?: { onEnd?: () => void; fallbackMs?: number; clipKey?: string },
  ): void {
    this.stop();
    const token = this.activeToken;
    const estimatedMs = opts?.fallbackMs ?? Math.max(4500, Math.min(18000, text.length * 64));

    if (this.muted) {
      if (opts?.onEnd) {
        this.fallbackTimer = window.setTimeout(() => {
          if (this.activeToken === token) opts.onEnd?.();
        }, estimatedMs);
      }
      return;
    }

    const customUrl = opts?.clipKey ? this.customClips[opts.clipKey] : undefined;
    if (customUrl && typeof Audio !== 'undefined') {
      try {
        const audio = new Audio(customUrl);
        this.activeAudio = audio;
        let finished = false;
        const finishOnce = () => {
          if (finished || this.activeToken !== token) return;
          finished = true;
          window.clearTimeout(this.fallbackTimer);
          if (this.activeAudio === audio) this.activeAudio = null;
          opts?.onEnd?.();
        };
        audio.onended = finishOnce;
        audio.onerror = () => {
          if (finished || this.activeToken !== token) return;
          // Seamlessly fall back to Web Speech TTS if custom audio fails on a device
          if (this.activeAudio === audio) this.activeAudio = null;
          this.speakWithTts(text, token, estimatedMs, opts?.onEnd);
        };
        this.fallbackTimer = window.setTimeout(finishOnce, Math.max(estimatedMs, 26000));
        const playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            if (finished || this.activeToken !== token) return;
            if (this.activeAudio === audio) this.activeAudio = null;
            this.speakWithTts(text, token, estimatedMs, opts?.onEnd);
          });
        }
        return;
      } catch {
        // Fall through cleanly to TTS
      }
    }

    this.speakWithTts(text, token, estimatedMs, opts?.onEnd);
  }

  private speakWithTts(
    text: string,
    token: number,
    estimatedMs: number,
    onEnd?: () => void,
  ): void {
    if (this.activeToken !== token) return;
    if (!this.isSupported()) {
      if (onEnd) {
        this.fallbackTimer = window.setTimeout(() => {
          if (this.activeToken === token) onEnd();
        }, estimatedMs);
      }
      return;
    }

    try {
      this.pickFrenchVoice();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = this.preferredVoice?.lang || 'fr-FR';
      if (this.preferredVoice) {
        utter.voice = this.preferredVoice;
      }
      utter.rate = 0.98;
      utter.pitch = 1.02;
      utter.volume = 1.0;

      let finished = false;
      const finishOnce = () => {
        if (finished || this.activeToken !== token) return;
        finished = true;
        window.clearTimeout(this.fallbackTimer);
        onEnd?.();
      };

      utter.onend = finishOnce;
      utter.onerror = finishOnce;

      // Safety timer in case mobile Safari/Chrome drops onend event
      this.fallbackTimer = window.setTimeout(finishOnce, estimatedMs + 3200);
      window.speechSynthesis.speak(utter);
    } catch {
      if (onEnd) {
        this.fallbackTimer = window.setTimeout(() => {
          if (this.activeToken === token) onEnd();
        }, estimatedMs);
      }
    }
  }

  public dispose(): void {
    this.stop();
    if (this.isSupported()) {
      try {
        window.speechSynthesis.removeEventListener('voiceschanged', this.handleVoicesChanged);
      } catch {
        // ignore
      }
    }
  }
}
