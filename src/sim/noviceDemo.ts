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
    radiusM: 22,
    kind: 'start',
  },
  {
    id: 'novice_gybe',
    label: 'Bouée Empannage',
    x: 6,
    z: -72,
    radiusM: 24,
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
      'Le char à voile fonctionne avec le vent. Les flèches de couleurs sur la plage et sur la voile indiquent sa force et sa direction.',
    voiceText:
      'Bienvenue au Char à Voile du Bout du Monde ! Le char à voile fonctionne uniquement avec le vent. Dans ce jeu, il est illustré par des flèches de couleurs sur la plage et des vecteurs sur la voile, qui indiquent sa force et sa direction.',
    tip: 'Bleu = vent réel · Cyan = vent apparent sur la voile · Vert = poussée',
    camera: 'dessus',
    minDurationSec: 8.5,
    maxDurationSec: 13.5,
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
      'Démarrez avec une voile assez ouverte, l’écoute (la corde) assez relâchée pour lancer le char en douceur.',
    voiceText:
      'Vous devez démarrer avec une voile assez ouverte, l’écoute — la corde — assez relâchée. Regardez les vecteurs verts sur la voile : le char s’élance en douceur.',
    tip: 'Écoute relâchée (~25-35 %) au démarrage pour laisser la voile gonfler sans freiner.',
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
      'Le char prend de la vitesse : venez border (tirer) progressivement sur votre écoute pour qu’il accélère.',
    voiceText:
      'Votre char à voile prend de la vitesse ! Au fur et à mesure, venez border — c’est-à-dire tirer progressivement sur votre écoute — pour qu’il accélère.',
    tip: 'Plus vous accélérez, plus le vent apparent (cyan) bascule vers l’avant : on tire sur l’écoute.',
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
      'Tournez avec le vent dans le dos, en courbe douce (jamais trop brusque), en relâchant légèrement l’écoute en milieu de virage, puis repassez travers vers le départ.',
    voiceText:
      'Lors de votre premier virage, vous allez tourner avec le vent dans le dos : c’est l’empannage. Votre virage ne doit pas être trop court ni trop brusque, et votre écoute doit être légèrement relâchée en milieu de virage. Terminez votre virage en repassant travers au vent vers votre point de départ.',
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
      'De retour au départ, tournez sec face au vent et relâchez complètement votre écoute en fin de virage.',
    voiceText:
      'Lorsque vous arrivez de nouveau au départ, tournez sec face au vent et relâchez votre écoute en fin de virage. La voile se vide et le char s’arrête en toute sécurité.',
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
    shortLabel: 'À vous !',
    caption:
      'Ça y est, vous avez effectué votre premier tour de char à voile virtuel ! Maintenant, à vous d’essayer — et on vous attend sur la plage pour les sensations !',
    voiceText:
      'Ça y est, vous avez effectué votre premier tour de char à voile virtuel ! Maintenant, essayez à votre tour avec les deux commandes, et on vous attend sur la plage de Lestrevet pour les vraies sensations !',
    tip: 'Seulement 2 commandes : Direction (gauche / droite) et Écoute (relâcher / tirer).',
    camera: 'char',
    minDurationSec: 7.0,
    maxDurationSec: 12.0,
    highlightControl: 'none',
  },
];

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
    voiceHint: 'À vous de jouer ! Gardez la voile ouverte, écoute relâchée autour de 30 pour cent, pour démarrer tout en douceur.',
  },
  sheet_accel: {
    id: 'sheet_accel',
    stepNumber: 2,
    title: '2. Borde pour accélérer',
    instruction: 'Tire progressivement l’écoute vers le bas (Border) jusqu’à 65–80 % pour prendre de la vitesse !',
    voiceHint: 'Super départ ! Maintenant, tirez progressivement sur l’écoute pour border la voile et accélérer.',
  },
  gybe_return: {
    id: 'gybe_return',
    stepNumber: 3,
    title: '3. Empanne vers la bouée',
    instruction:
      'À la bouée, tourne doucement à droite (vent dans le dos) en relâchant un peu l’écoute, puis reviens travers vers le départ.',
    voiceHint: 'Bien joué ! À la bouée, faites un virage large vers la droite avec le vent dans le dos, en relâchant légèrement l’écoute, puis revenez vers le départ.',
  },
  stop_upwind: {
    id: 'stop_upwind',
    stepNumber: 4,
    title: '4. Arrête-toi face au vent',
    instruction:
      'De retour près du départ, tourne sec vers la mer (face au vent) et relâche l’écoute tout en haut (Choquer 0 %).',
    voiceHint: 'Parfait, vous revenez au départ ! Tournez sec face au vent vers la mer et relâchez complètement l’écoute pour vous arrêter.',
  },
  completed: {
    id: 'completed',
    stepNumber: 5,
    title: 'Premier tour virtuel réussi !',
    instruction:
      'Bravo ! Vous maîtrisez les bases : travers, border, empannage et arrêt face au vent. On vous attend sur la plage de Lestrevet !',
    voiceHint: 'Bravo ! Ça y est, vous avez effectué votre premier tour de char à voile virtuel ! Maintenant, on vous attend sur la plage pour les vraies sensations !',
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
    // Smooth wide downwind gybe (turning clockwise 0 -> +90° East downwind -> +180° South Travers)
    // Eases sheet smoothly in the middle of the turn (when heading is near East downwind),
    // then finishes on Travers heading South (Math.PI) back toward Start!
    const hDeg = (((headingRad * 180) / Math.PI) % 360 + 360) % 360;
    const isNearSouth = Math.abs(normalizeAngleRad(Math.PI - headingRad)) < 0.16;

    if (!isNearSouth && (hDeg < 185 || hDeg > 330)) {
      // Gentle controlled downwind arc (never abrupt!)
      const progress = clamp((hDeg > 330 ? 0 : hDeg) / 180, 0, 1);
      // Peak ease right in the middle of the gybe (progress ~ 0.5 -> trim ~ 0.44)
      const midTurnBell = Math.sin(progress * Math.PI);
      const trim = 0.72 - midTurnBell * 0.28;
      // Smooth moderate steering angle
      const steer = progress > 0.82 ? 0.24 : 0.38;
      return {
        paused: false,
        steer,
        sheetTrim: trim,
      };
    }

    // Completed gybe: sail straight South (Math.PI) back toward Start at Travers
    const errSouth = normalizeAngleRad(Math.PI - headingRad);
    const steer = clamp(errSouth * 1.4, -0.4, 0.4);
    return {
      paused: false,
      steer,
      sheetTrim: 0.68,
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
    if (!this.isSupported()) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }

  public speak(text: string, opts?: { onEnd?: () => void; fallbackMs?: number }): void {
    this.stop();
    const token = this.activeToken;
    const estimatedMs = opts?.fallbackMs ?? Math.max(4500, Math.min(18000, text.length * 64));

    if (this.muted || !this.isSupported()) {
      if (opts?.onEnd) {
        this.fallbackTimer = window.setTimeout(() => {
          if (this.activeToken === token) opts.onEnd?.();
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
        opts?.onEnd?.();
      };

      utter.onend = finishOnce;
      utter.onerror = finishOnce;

      // Safety timer in case mobile Safari/Chrome drops onend event
      this.fallbackTimer = window.setTimeout(finishOnce, estimatedMs + 3200);
      window.speechSynthesis.speak(utter);
    } catch {
      if (opts?.onEnd) {
        this.fallbackTimer = window.setTimeout(() => {
          if (this.activeToken === token) opts.onEnd?.();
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
