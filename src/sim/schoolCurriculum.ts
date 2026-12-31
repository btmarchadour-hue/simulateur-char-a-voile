export type SchoolModuleId =
  | 'demo'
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

export type SchoolModuleCategory = 'fondamentaux' | 'manoeuvres' | 'securite';

export interface SchoolModuleSpec {
  id: SchoolModuleId;
  number: string;
  shortTitle: string;
  title: string;
  subtitle: string;
  durationLabel: string;
  competency: string;
  category: SchoolModuleCategory;
  isFinalTest?: boolean;
}

export const SCHOOL_CATEGORY_LABELS: Record<SchoolModuleCategory, string> = {
  fondamentaux: 'Fondamentaux · Premiers bords',
  manoeuvres: 'Manœuvres & Maîtrise du vent',
  securite: 'Sécurité plage & Validation',
};

export const SCHOOL_MODULES: SchoolModuleSpec[] = [
  {
    id: 'demo',
    number: '01',
    shortTitle: 'Démo',
    title: 'Lire le vent et la voile',
    subtitle: 'Démonstration 3D commentée à la voix : fenêtre de vent et 3 flèches sur la voile.',
    durationLabel: '1 min 30',
    competency: 'Lecture du vent & réglage visuel',
    category: 'fondamentaux',
  },
  {
    id: 'clean_start',
    number: '02',
    shortTitle: 'Départ',
    title: 'Départ propre depuis l’arrêt',
    subtitle: 'Partir face au vent, abattre voile ouverte sans bloquer la voile puis border dès que le char roule.',
    durationLabel: '1 min',
    competency: 'Départ sans décrocher la voile',
    category: 'fondamentaux',
  },
  {
    id: 'first_lap',
    number: '03',
    shortTitle: '1er tour',
    title: 'Mon premier aller-retour',
    subtitle: 'Démarrer voile ouverte, border pour accélérer, empanner en douceur et s’arrêter face au vent.',
    durationLabel: '2 min',
    competency: 'Travers, écoute & empannage',
    category: 'fondamentaux',
  },
  {
    id: 'gust_reflex',
    number: '04',
    shortTitle: 'Rafale',
    title: 'Réflexe sécurité : la rafale',
    subtitle: 'Sentir la roue arrière décoller et relâcher l’écoute immédiatement sans se crisper.',
    durationLabel: '1 min',
    competency: 'Gestion des rafales & sécurité',
    category: 'fondamentaux',
  },
  {
    id: 'parking_garage',
    number: '05',
    shortTitle: 'Garage',
    title: 'Arrêt de précision au garage',
    subtitle: 'Anticiper son élan, tourner sec face au vent et s’immobiliser entre les 4 plots.',
    durationLabel: '1 min 30',
    competency: 'Freinage face au vent & maîtrise',
    category: 'fondamentaux',
  },
  {
    id: 'upwind_tack',
    number: '06',
    shortTitle: 'Louvoyage',
    title: 'Remonter au vent en zig-zag',
    subtitle: 'Rejoindre une bouée placée face au vent en tirant des bords au près avec au moins un virement propre.',
    durationLabel: '2 min',
    competency: 'Remontée au près & virement de bord',
    category: 'manoeuvres',
  },
  {
    id: 'smooth_gybe',
    number: '07',
    shortTitle: '3 Empannages',
    title: 'Enchaîner 3 empannages guidés',
    subtitle: 'Enchaîner 3 empannages en douceur (droite, gauche, droite) autour de 2 bouées en accompagnant l’écoute.',
    durationLabel: '2 min 30',
    competency: '3 passages dos au vent maîtrisés',
    category: 'manoeuvres',
  },
  {
    id: 'apparent_wind',
    number: '08',
    shortTitle: 'Vent app.',
    title: 'Réglage fin du vent apparent',
    subtitle: 'Garder la voile dans le vert pendant 6 secondes en accélérant pendant que le vent apparent refuse.',
    durationLabel: '1 min 30',
    competency: 'Suivi continu du vent apparent',
    category: 'manoeuvres',
  },
  {
    id: 'two_wheels',
    number: '09',
    shortTitle: '2 roues',
    title: 'Équilibre sur deux roues',
    subtitle: 'Lever la roue au vent puis doser finement l’écoute pour tenir 4 secondes sans chavirer.',
    durationLabel: '1 min 30',
    competency: 'Dosage fin & équilibre sur 2 roues',
    category: 'manoeuvres',
  },
  {
    id: 'wind_lab',
    number: '10',
    shortTitle: 'Labo',
    title: 'Labo des Allures & Briefing',
    subtitle: 'Observer les 4 allures clés (Travers, Près, Largue et Zone d’arrêt) et le vent apparent en 3D.',
    durationLabel: '1 min 30',
    competency: 'Allures & vent apparent',
    category: 'manoeuvres',
  },
  {
    id: 'right_of_way',
    number: '11',
    shortTitle: 'Priorités',
    title: 'Priorités & croisements plage',
    subtitle: 'Laisser passer un char prioritaire (tribord amure) et dépasser en gardant sa marge de sécurité.',
    durationLabel: '1 min 30',
    competency: 'Règles de priorité & marges',
    category: 'securite',
  },
  {
    id: 'beach_hazards',
    number: '12',
    shortTitle: 'Obstacles',
    title: 'Lecture de plage & obstacles',
    subtitle: 'Adapter sa trajectoire autour des promeneurs, bâche d’eau et bande de sable mou près de la dune.',
    durationLabel: '1 min 30',
    competency: 'Anticipation terrain & sécurité tiers',
    category: 'securite',
  },
  {
    id: 'final_course',
    number: '13',
    shortTitle: '3 bouées',
    title: 'Test final : Parcours 3 bouées (2 tours)',
    subtitle: 'Enchaîner 2 tours complets sur un triangle 3 bouées (près, largue, passage ligne) pour valider la préparation.',
    durationLabel: '2 min 30',
    competency: 'Parcours complet 3 bouées · 2 tours',
    category: 'securite',
    isFinalTest: true,
  },
];

export const ALL_SCHOOL_MODULE_IDS: SchoolModuleId[] = SCHOOL_MODULES.map((m) => m.id);

export const DEFAULT_STANDARD_STAGE_MODULES: SchoolModuleId[] = [
  'demo',
  'clean_start',
  'first_lap',
  'gust_reflex',
  'parking_garage',
  'two_wheels',
  'final_course',
];

export interface SchoolProgramPreset {
  id: string;
  label: string;
  description: string;
  modules: SchoolModuleId[];
  includeQuiz: boolean;
}

export const SCHOOL_PROGRAM_PRESETS: SchoolProgramPreset[] = [
  {
    id: 'initiation',
    label: 'Découverte (1re séance)',
    description: '5 fondamentaux essentiels + Quiz sécurité (~8 min).',
    modules: ['demo', 'clean_start', 'first_lap', 'gust_reflex', 'parking_garage'],
    includeQuiz: true,
  },
  {
    id: 'standard',
    label: 'Préparation complète',
    description: 'Fondamentaux + 2 roues + Parcours 3 bouées + Quiz.',
    modules: DEFAULT_STANDARD_STAGE_MODULES,
    includeQuiz: true,
  },
  {
    id: 'perfectionnement',
    label: 'Manœuvres & Vent',
    description: 'Louvoyage, empannage doux, vent apparent, 2 roues, Labo et 3 bouées.',
    modules: ['upwind_tack', 'smooth_gybe', 'apparent_wind', 'two_wheels', 'wind_lab', 'final_course'],
    includeQuiz: false,
  },
  {
    id: 'securite',
    label: 'Sécurité & Plage',
    description: 'Rafale, arrêt garage, priorités, obstacles Lestrevet et Quiz.',
    modules: ['gust_reflex', 'parking_garage', 'right_of_way', 'beach_hazards', 'final_course'],
    includeQuiz: true,
  },
];

export function sanitizeSelectedModules(raw: unknown): SchoolModuleId[] {
  if (!Array.isArray(raw)) return [...DEFAULT_STANDARD_STAGE_MODULES];
  const valid = new Set<SchoolModuleId>();
  for (const item of raw) {
    if (typeof item === 'string' && (ALL_SCHOOL_MODULE_IDS as string[]).includes(item)) {
      valid.add(item as SchoolModuleId);
    }
  }
  const ordered = ALL_SCHOOL_MODULE_IDS.filter((id) => valid.has(id));
  return ordered.length > 0 ? ordered : [...DEFAULT_STANDARD_STAGE_MODULES];
}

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

export const SCHOOL_QUIZ_PASS_SCORE = 5;

export interface SchoolPrepEvaluation {
  isReadyForBeach: boolean;
  hasStarted: boolean;
  statusLabel: string;
  shortStatus: string;
  sealHex: string;
  completedCount: number;
  totalModules: number;
  overallPercent: number;
  nextStepHint: string;
}

export function computeSchoolPrepStatus(
  completedModules: Record<SchoolModuleId, boolean>,
  bestQuizScore: number | null,
  selectedModuleIds?: SchoolModuleId[],
  includeQuiz = true,
): SchoolPrepEvaluation {
  const activeModules =
    selectedModuleIds && selectedModuleIds.length > 0
      ? SCHOOL_MODULES.filter((m) => selectedModuleIds.includes(m.id))
      : SCHOOL_MODULES;

  const quiz = bestQuizScore ?? 0;
  const totalModules = Math.max(1, activeModules.length);
  const completedCount = activeModules.filter((m) => completedModules[m.id]).length;
  const hasStarted = completedCount > 0 || (includeQuiz && bestQuizScore !== null);

  const moduleWeight = includeQuiz ? 75 : 100;
  const quizWeight = includeQuiz ? 25 : 0;
  const modulePart = (completedCount / totalModules) * moduleWeight;
  const quizPart =
    includeQuiz
      ? (Math.min(SCHOOL_QUIZ_QUESTIONS.length, quiz) / SCHOOL_QUIZ_QUESTIONS.length) * quizWeight
      : 0;
  const overallPercent = Math.round(modulePart + quizPart);

  const quizOk = !includeQuiz || quiz >= SCHOOL_QUIZ_PASS_SCORE;
  const isReadyForBeach = completedCount === totalModules && quizOk;

  if (isReadyForBeach) {
    return {
      isReadyForBeach: true,
      hasStarted: true,
      statusLabel: 'Préparation validée · Prêt pour la plage',
      shortStatus: 'Prêt plage',
      sealHex: '#059669',
      completedCount,
      totalModules,
      overallPercent: 100,
      nextStepHint:
        'Tous les ateliers demandés sont validés : rendez-vous sur le sable de Lestrevet !',
    };
  }

  const remainingMods = activeModules.filter((m) => !completedModules[m.id]);
  const nextParts: string[] = [];
  if (remainingMods.length > 0) {
    const first = remainingMods[0];
    nextParts.push(`${first.number}. ${first.shortTitle}`);
    if (remainingMods.length > 1) {
      nextParts.push(`+${remainingMods.length - 1} autre${remainingMods.length - 1 > 1 ? 's' : ''}`);
    }
  }
  if (includeQuiz && quiz < SCHOOL_QUIZ_PASS_SCORE) {
    nextParts.push(`Quiz ≥ ${SCHOOL_QUIZ_PASS_SCORE}/${SCHOOL_QUIZ_QUESTIONS.length}`);
  }

  if (!hasStarted) {
    const firstMod = activeModules[0];
    return {
      isReadyForBeach: false,
      hasStarted: false,
      statusLabel: 'Préparation à démarrer',
      shortStatus: 'À démarrer',
      sealHex: '#475569',
      completedCount,
      totalModules,
      overallPercent,
      nextStepHint: firstMod
        ? `Commence par « ${firstMod.title} » puis suis le programme prévu.`
        : 'Lance ton premier atelier pour démarrer la préparation.',
    };
  }

  return {
    isReadyForBeach: false,
    hasStarted: true,
    statusLabel: `Préparation en cours (${completedCount}/${totalModules})`,
    shortStatus: `${completedCount}/${totalModules} ateliers`,
    sealHex: '#0284c7',
    completedCount,
    totalModules,
    overallPercent,
    nextStepHint: `Reste à valider : ${nextParts.join(' · ')}.`,
  };
}

export function formatSchoolDurationSec(sec: number | null | undefined): string {
  if (typeof sec !== 'number' || !Number.isFinite(sec) || sec <= 0) return '—';
  const totalSec = Math.round(sec);
  const mins = Math.floor(totalSec / 60);
  const rem = totalSec % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export interface SchoolProgressState {
  studentName: string;
  clubName: string;
  completedModules: Record<SchoolModuleId, boolean>;
  bestQuizScore: number | null;
  bestFinalCourseSec: number | null;
  quizCompletedAt: string | null;
}

const SCHOOL_PROGRESS_STORAGE_KEY = 'cvbm_school_progress_v1';

export const DEFAULT_SCHOOL_CLUB_NAME = 'Char à Voile du Bout du Monde · Lestrevet';

export function createEmptyCompletedModules(): Record<SchoolModuleId, boolean> {
  return {
    demo: false,
    clean_start: false,
    first_lap: false,
    gust_reflex: false,
    parking_garage: false,
    upwind_tack: false,
    smooth_gybe: false,
    apparent_wind: false,
    two_wheels: false,
    wind_lab: false,
    right_of_way: false,
    beach_hazards: false,
    final_course: false,
  };
}

export const DEFAULT_SCHOOL_PROGRESS: SchoolProgressState = {
  studentName: '',
  clubName: DEFAULT_SCHOOL_CLUB_NAME,
  completedModules: createEmptyCompletedModules(),
  bestQuizScore: null,
  bestFinalCourseSec: null,
  quizCompletedAt: null,
};

export function loadSchoolProgress(): SchoolProgressState {
  try {
    const raw = window.localStorage.getItem(SCHOOL_PROGRESS_STORAGE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_SCHOOL_PROGRESS,
        completedModules: createEmptyCompletedModules(),
      };
    }
    const parsed = JSON.parse(raw) as Partial<SchoolProgressState>;
    const rawMods = parsed.completedModules ?? ({} as Partial<Record<SchoolModuleId, boolean>>);
    return {
      studentName: typeof parsed.studentName === 'string' ? parsed.studentName.slice(0, 28) : '',
      clubName:
        typeof parsed.clubName === 'string' && parsed.clubName.trim().length > 0
          ? parsed.clubName.slice(0, 52)
          : DEFAULT_SCHOOL_CLUB_NAME,
      completedModules: {
        demo: Boolean(rawMods.demo),
        clean_start: Boolean(rawMods.clean_start),
        first_lap: Boolean(rawMods.first_lap),
        gust_reflex: Boolean(rawMods.gust_reflex),
        parking_garage: Boolean(rawMods.parking_garage),
        upwind_tack: Boolean(rawMods.upwind_tack),
        smooth_gybe: Boolean(rawMods.smooth_gybe),
        apparent_wind: Boolean(rawMods.apparent_wind),
        two_wheels: Boolean(rawMods.two_wheels),
        wind_lab: Boolean(rawMods.wind_lab),
        right_of_way: Boolean(rawMods.right_of_way),
        beach_hazards: Boolean(rawMods.beach_hazards),
        final_course: Boolean(rawMods.final_course),
      },
      bestQuizScore:
        typeof parsed.bestQuizScore === 'number' && Number.isFinite(parsed.bestQuizScore)
          ? Math.max(0, Math.min(SCHOOL_QUIZ_QUESTIONS.length, Math.round(parsed.bestQuizScore)))
          : null,
      bestFinalCourseSec:
        typeof parsed.bestFinalCourseSec === 'number' &&
        Number.isFinite(parsed.bestFinalCourseSec) &&
        parsed.bestFinalCourseSec > 1
          ? Math.min(1800, Math.round(parsed.bestFinalCourseSec * 10) / 10)
          : null,
      quizCompletedAt: typeof parsed.quizCompletedAt === 'string' ? parsed.quizCompletedAt : null,
    };
  } catch {
    return {
      ...DEFAULT_SCHOOL_PROGRESS,
      completedModules: createEmptyCompletedModules(),
    };
  }
}

export function saveSchoolProgress(state: SchoolProgressState): void {
  try {
    window.localStorage.setItem(SCHOOL_PROGRESS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota / privacy errors
  }
}

export function countCompletedSchoolModules(
  state: SchoolProgressState,
  selectedModuleIds?: SchoolModuleId[],
): number {
  const list =
    selectedModuleIds && selectedModuleIds.length > 0
      ? SCHOOL_MODULES.filter((m) => selectedModuleIds.includes(m.id))
      : SCHOOL_MODULES;
  return list.filter((m) => state.completedModules[m.id]).length;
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
