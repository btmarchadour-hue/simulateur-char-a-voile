export type SchoolModuleId =
  | 'demo'
  | 'first_lap'
  | 'gust_reflex'
  | 'two_wheels'
  | 'parking_garage'
  | 'wind_lab';

export interface SchoolModuleSpec {
  id: SchoolModuleId;
  number: string;
  title: string;
  subtitle: string;
  durationLabel: string;
  competency: string;
}

export const SCHOOL_MODULES: SchoolModuleSpec[] = [
  {
    id: 'demo',
    number: '01',
    title: 'Lire le vent et la voile',
    subtitle: 'Démonstration 3D commentée à la voix : fenêtre de vent et 3 flèches sur la voile.',
    durationLabel: '1 min 30',
    competency: 'Lecture du vent & réglage visuel',
  },
  {
    id: 'first_lap',
    number: '02',
    title: 'Mon premier aller-retour',
    subtitle: 'Démarrer voile ouverte, border pour accélérer, empanner en douceur et s’arrêter face au vent.',
    durationLabel: '2 min',
    competency: 'Travers, écoute & empannage',
  },
  {
    id: 'gust_reflex',
    number: '03',
    title: 'Réflexe sécurité : la rafale',
    subtitle: 'Sentir la roue arrière décoller et relâcher l’écoute immédiatement sans se crisper.',
    durationLabel: '1 min',
    competency: 'Gestion des rafales & sécurité',
  },
  {
    id: 'two_wheels',
    number: '04',
    title: 'Équilibre sur deux roues',
    subtitle: 'Lever la roue au vent puis doser finement l’écoute pour tenir 4 secondes sans chavirer.',
    durationLabel: '1 min 30',
    competency: 'Dosage fin & équilibre sur 2 roues',
  },
  {
    id: 'parking_garage',
    number: '05',
    title: 'Arrêt de précision au garage',
    subtitle: 'Anticiper son élan, tourner sec face au vent et s’immobiliser entre les 4 plots.',
    durationLabel: '1 min 30',
    competency: 'Freinage face au vent & maîtrise',
  },
  {
    id: 'wind_lab',
    number: '06',
    title: 'Labo des Allures & Briefing',
    subtitle: 'Explorer la rose des allures 3D au sol, le vent apparent et le ralenti moniteur.',
    durationLabel: 'Libre',
    competency: 'Allures & vent apparent',
  },
];

export interface SchoolQuizQuestion {
  id: string;
  question: string;
  choices: string[];
  correctIndex: number;
  explanation: string;
}

export const SCHOOL_QUIZ_QUESTIONS: SchoolQuizQuestion[] = [
  {
    id: 'start_sheet',
    question: 'Comment doit être réglée ton écoute pour démarrer en douceur travers au vent ?',
    choices: [
      'Tirée à fond (bordée à 100 %) dès l’arrêt',
      'Assez relâchée (voile ouverte autour de 30 %) puis bordée progressivement',
      'Complètement lâchée à 0 % pendant toute la ligne droite',
    ],
    correctIndex: 1,
    explanation:
      'À l’arrêt, le vent arrive de côté : une voile trop bordée décroche. On démarre voile ouverte, puis on borde au fur et à mesure que le char accélère.',
  },
  {
    id: 'sail_arrows',
    question: 'Sur la voile, les 3 flèches deviennent orange : que dois-tu faire ?',
    choices: [
      'Choquer légèrement (relâcher la corde) car la voile est trop bordée',
      'Border encore plus fort pour forcer le vent',
      'Tourner brusquement vent dans le dos',
    ],
    correctIndex: 0,
    explanation:
      'Bleu = voile trop ouverte (border) · Vert = écoulement optimal · Orange = voile trop bordée (choquer légèrement pour retrouver la poussée).',
  },
  {
    id: 'gust_reflex',
    question: 'Une rafale arrive et la roue arrière du côté du vent décolle du sable. Quel est le réflexe sécurité ?',
    choices: [
      'Tirer encore plus fort sur l’écoute pour stabiliser le char',
      'Relâcher immédiatement l’écoute (choquer) pour vider la voile',
      'Lâcher le palonnier et freiner avec les pieds au sol',
    ],
    correctIndex: 1,
    explanation:
      'Ne jamais se crisper sur la corde ! Relâcher l’écoute vide instantanément la puissance de la voile et repose la roue en douceur.',
  },
  {
    id: 'gybe_turn',
    question: 'Pour réussir ton premier virage vent dans le dos (empannage), comment négocier la courbe ?',
    choices: [
      'Virage très sec sur place en gardant l’écoute bloquée à fond',
      'Courbe large et douce en relâchant légèrement l’écoute au milieu du virage',
      'S’arrêter complètement avant chaque virage',
    ],
    correctIndex: 1,
    explanation:
      'Un empannage maîtrisé se fait sur une trajectoire ample et fluide, avec l’écoute un peu choquée pour accompagner le passage de la bôme.',
  },
  {
    id: 'stop_wind',
    question: 'Quelle est la manœuvre officielle pour s’arrêter en toute sécurité sur la plage ?',
    choices: [
      'Tourner franc face au vent (zone morte) et relâcher complètement l’écoute',
      'Rouler vent dans le dos en tirant l’écoute au maximum',
      'Sauter hors du char dès qu’il ralentit',
    ],
    correctIndex: 0,
    explanation:
      'Un char à voile n’a pas de freins mécaniques : c’est la zone morte face au vent (bout au vent) + écoute totalement relâchée qui stoppe le char net.',
  },
  {
    id: 'two_wheels_balance',
    question: 'En équilibre sur deux roues, la roue au vent monte trop haut (au-delà de 28°). Quel réglage permet de garder le contrôle ?',
    choices: [
      'Choquer légèrement l’écoute de quelques centimètres pour stabiliser l’inclinaison',
      'Tirer l’écoute à fond et braquer brusquement vers le vent',
      'Lâcher complètement le palonnier sans toucher à l’écoute',
    ],
    correctIndex: 0,
    explanation:
      'L’équilibre sur deux roues se dose au millimètre avec l’écoute : on choque légèrement dès que le char monte trop, puis on re-borde en douceur si la roue redescend.',
  },
];

export interface SchoolProgressState {
  studentName: string;
  completedModules: Record<SchoolModuleId, boolean>;
  bestQuizScore: number | null;
  quizCompletedAt: string | null;
}

const SCHOOL_PROGRESS_STORAGE_KEY = 'cvbm_school_progress_v1';

export const DEFAULT_SCHOOL_PROGRESS: SchoolProgressState = {
  studentName: '',
  completedModules: {
    demo: false,
    first_lap: false,
    gust_reflex: false,
    two_wheels: false,
    parking_garage: false,
    wind_lab: false,
  },
  bestQuizScore: null,
  quizCompletedAt: null,
};

export function loadSchoolProgress(): SchoolProgressState {
  try {
    const raw = window.localStorage.getItem(SCHOOL_PROGRESS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SCHOOL_PROGRESS, completedModules: { ...DEFAULT_SCHOOL_PROGRESS.completedModules } };
    const parsed = JSON.parse(raw) as Partial<SchoolProgressState>;
    return {
      studentName: typeof parsed.studentName === 'string' ? parsed.studentName.slice(0, 28) : '',
      completedModules: {
        demo: Boolean(parsed.completedModules?.demo),
        first_lap: Boolean(parsed.completedModules?.first_lap),
        gust_reflex: Boolean(parsed.completedModules?.gust_reflex),
        two_wheels: Boolean(parsed.completedModules?.two_wheels),
        parking_garage: Boolean(parsed.completedModules?.parking_garage),
        wind_lab: Boolean(parsed.completedModules?.wind_lab),
      },
      bestQuizScore:
        typeof parsed.bestQuizScore === 'number' && Number.isFinite(parsed.bestQuizScore)
          ? Math.max(0, Math.min(SCHOOL_QUIZ_QUESTIONS.length, Math.round(parsed.bestQuizScore)))
          : null,
      quizCompletedAt: typeof parsed.quizCompletedAt === 'string' ? parsed.quizCompletedAt : null,
    };
  } catch {
    return { ...DEFAULT_SCHOOL_PROGRESS, completedModules: { ...DEFAULT_SCHOOL_PROGRESS.completedModules } };
  }
}

export function saveSchoolProgress(state: SchoolProgressState): void {
  try {
    window.localStorage.setItem(SCHOOL_PROGRESS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota / privacy errors
  }
}

export function countCompletedSchoolModules(state: SchoolProgressState): number {
  return SCHOOL_MODULES.filter((m) => state.completedModules[m.id]).length;
}

export interface PointOfSailInfo {
  id: 'bout_au_vent' | 'pres' | 'travers' | 'largue' | 'vent_arriere';
  label: string;
  shortLabel: string;
  advice: string;
  accentHex: string;
  targetTrimMin: number;
  targetTrimMax: number;
}

/**
 * Classifies the yacht's true wind angle (0° = dead into wind, 90° = beam reach, 180° = dead downwind)
 * for live pedagogical readouts & ground wind-rose highlighting.
 */
export function classifyPointOfSail(absTrueWindAngleDeg: number): PointOfSailInfo {
  const a = Math.max(0, Math.min(180, Math.abs(absTrueWindAngleDeg)));
  if (a < 38) {
    return {
      id: 'bout_au_vent',
      label: 'Bout au vent (Zone morte)',
      shortLabel: 'Zone d’arrêt',
      advice: 'La voile ne peut plus propulser : idéal pour freiner et s’arrêter.',
      accentHex: '#e11d48',
      targetTrimMin: 0,
      targetTrimMax: 0.08,
    };
  }
  if (a < 74) {
    return {
      id: 'pres',
      label: 'Au près (Remontée au vent)',
      shortLabel: 'Près',
      advice: 'Voile bien bordée, vent apparent très fort de l’avant.',
      accentHex: '#0284c7',
      targetTrimMin: 0.72,
      targetTrimMax: 0.96,
    };
  }
  if (a <= 108) {
    return {
      id: 'travers',
      label: 'Travers au vent (Allure école)',
      shortLabel: 'Travers',
      advice: 'Allure la plus stable : démarre voile ouverte puis borde avec la vitesse.',
      accentHex: '#059669',
      targetTrimMin: 0.35,
      targetTrimMax: 0.78,
    };
  }
  if (a <= 152) {
    return {
      id: 'largue',
      label: 'Au largue (Vent 3/4 arrière)',
      shortLabel: 'Largue',
      advice: 'Ouvre un peu la voile pour profiter de la poussée en douceur.',
      accentHex: '#d97706',
      targetTrimMin: 0.25,
      targetTrimMax: 0.62,
    };
  }
  return {
    id: 'vent_arriere',
    label: 'Vent arrière (Empannage)',
    shortLabel: 'Vent arrière',
    advice: 'Choque légèrement l’écoute pour accompagner le passage de la bôme.',
    accentHex: '#64748b',
    targetTrimMin: 0.15,
    targetTrimMax: 0.45,
  };
}
