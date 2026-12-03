import React from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Compass,
  RotateCcw,
  Shield,
  Sliders,
  Wind,
  Zap,
} from 'lucide-react';
import type { NoviceLessonId, SimTelemetry, WindConfig } from '../sim/types';

export interface NoviceLessonDef {
  id: NoviceLessonId;
  num: number;
  shortTitle: string;
  title: string;
  principle: string;
  goalText: string;
  actionLabel?: string;
}

export const NOVICE_LESSONS: NoviceLessonDef[] = [
  {
    id: 'wind_allures',
    num: 1,
    shortTitle: 'Vent & Allures',
    title: '1. Pourquoi le char avance avec le vent de côté',
    principle:
      'La voile fonctionne comme une aile d’avion : face au vent (zone morte), elle flotte sans tirer. En tournant de côté (travers), l’air accélère sur la voile et propulse le char.',
    goalText: 'Tournez au travers (Q / D ou barre en bas) pour dépasser 22 km/h.',
    actionLabel: 'Afficher les forces 3D',
  },
  {
    id: 'sheet_trim',
    num: 2,
    shortTitle: 'Border / Choquer',
    title: '2. L’écoute : l’accélérateur de la voile',
    principle:
      'Tirer l’écoute (border) ferme la voile ; la relâcher (choquer) l’ouvre. Trop ouverte, elle fasèye ; trop fermée, elle décroche et freine. Le bon réglage suit les filets d’air verts.',
    goalText: 'Réglez l’écoute manuellement (rail à droite) jusqu’à obtenir « Bien réglé ».',
    actionLabel: 'Passer en écoute manuelle',
  },
  {
    id: 'turns',
    num: 3,
    shortTitle: 'Virer / Empanner',
    title: '3. Deux façons de faire demi-tour',
    principle:
      'Virer de bord (passer nez face au vent) ralentit le char en douceur. Empanner (passer vent arrière) fait traverser la bôme plus vite : il faut choquer un peu avant.',
    goalText: 'Effectuez un demi-tour complet pour faire passer la voile de l’autre côté.',
    actionLabel: 'Vue Dessus pour observer',
  },
  {
    id: 'heel_gust',
    num: 4,
    shortTitle: 'Risée & Équilibre',
    title: '4. Gérer une risée sans chavirer',
    principle:
      'Quand une risée orange/rouge arrive, la poussée latérale lève la roue au vent. Le bon réflexe : choquer l’écoute (ou touche [X]) pour vider la voile et reposer la roue.',
    goalText: 'Envoyez une risée, observez le char pencher puis maîtrisez-le sans chavirer.',
    actionLabel: 'Envoyer une risée (+12 kts)',
  },
  {
    id: 'safety_stop',
    num: 5,
    shortTitle: 'S’arrêter',
    title: '5. S’arrêter sans freins : face au vent',
    principle:
      'Un char à voile n’a pas de freins mécaniques ! Pour s’arrêter net et en sécurité, on tourne nez face au vent et on choque toute l’écoute : la voile bat comme un drapeau.',
    goalText: 'Placez le char face au vent (ou cliquez « Freiner ») pour descendre sous 5 km/h.',
    actionLabel: 'Freiner face au vent',
  },
];

interface NoviceLessonPanelProps {
  activeLessonId: NoviceLessonId;
  completedLessons: Record<NoviceLessonId, boolean>;
  telemetry: SimTelemetry;
  wind: WindConfig;
  onSelectLesson: (id: NoviceLessonId) => void;
  onRunLessonAction: (id: NoviceLessonId) => void;
  onQuickWindPreset: (kts: number) => void;
  onResetProgress: () => void;
  onSwitchToSport: () => void;
}

const WIND_PRESETS = [
  { label: 'Doux', kts: 10 },
  { label: 'Moyen', kts: 14 },
  { label: 'Soutenu', kts: 19 },
];

export const NoviceLessonPanel: React.FC<NoviceLessonPanelProps> = ({
  activeLessonId,
  completedLessons,
  telemetry,
  wind,
  onSelectLesson,
  onRunLessonAction,
  onQuickWindPreset,
  onResetProgress,
  onSwitchToSport,
}) => {
  const activeIdx = NOVICE_LESSONS.findIndex((l) => l.id === activeLessonId);
  const lesson = NOVICE_LESSONS[activeIdx] ?? NOVICE_LESSONS[0];
  const isDone = completedLessons[lesson.id];
  const completedCount = NOVICE_LESSONS.filter((l) => completedLessons[l.id]).length;
  const allCompleted = completedCount === NOVICE_LESSONS.length;
  const nextLesson = NOVICE_LESSONS[activeIdx + 1] ?? null;

  const getLiveFeedback = (): { tone: 'good' | 'warn' | 'info'; text: string } => {
    if (telemetry.surface === 'mer') {
      return { tone: 'warn', text: 'Vous touchez la mer : virez vers le sable dur à droite.' };
    }
    if (lesson.id === 'wind_allures') {
      if (telemetry.pointOfSail === 'Vent debout') {
        return { tone: 'warn', text: 'Vous êtes dans la zone morte face au vent : tournez pour repartir.' };
      }
      return {
        tone: telemetry.speedKmh >= 22 ? 'good' : 'info',
        text: `Allure actuelle : ${telemetry.pointOfSail} (${telemetry.speedKmh.toFixed(0)} km/h).`,
      };
    }
    if (lesson.id === 'sheet_trim') {
      if (telemetry.assistSheet) {
        return { tone: 'info', text: 'Cliquez ci-dessous pour prendre la main sur l’écoute.' };
      }
      if (telemetry.sailFlow === 'optimal') {
        return { tone: 'good', text: 'Écoulement vert optimal : la voile tire parfaitement !' };
      }
      if (telemetry.sailFlow === 'faseye') {
        return { tone: 'warn', text: 'La voile fasèye (trop ouverte) : descendez le curseur à droite pour border.' };
      }
      return { tone: 'warn', text: 'Voile décrochée (trop bordée) : remontez le curseur pour choquer.' };
    }
    if (lesson.id === 'turns') {
      return {
        tone: isDone ? 'good' : 'info',
        text: `Bôme actuellement à ${telemetry.boomAngleDeg >= 0 ? 'droite' : 'gauche'} (${Math.abs(telemetry.boomAngleDeg).toFixed(0)}°).`,
      };
    }
    if (lesson.id === 'heel_gust') {
      const heel = Math.abs(telemetry.heelDeg);
      if (heel >= 12) {
        return { tone: 'warn', text: `Roue au vent levée (${heel.toFixed(0)}°) ! Choquez [X] ou laissez NELLY agir.` };
      }
      return { tone: 'info', text: `Char stable (gîte ${heel.toFixed(0)}°). Envoyez une risée pour ressentir l’équilibre.` };
    }
    if (telemetry.speedKmh < 5 && (telemetry.pointOfSail === 'Vent debout' || telemetry.brakingToWind)) {
      return { tone: 'good', text: 'Char arrêté en sécurité nez au vent !' };
    }
    return {
      tone: 'info',
      text: `Vitesse ${telemetry.speedKmh.toFixed(0)} km/h · Tournez nez face au vent et choque la voile.`,
    };
  };

  const feedback = getLiveFeedback();

  return (
    <aside
      aria-label="Parcours découverte technique du char à voile"
      className="fixed top-[62px] right-3 z-10 w-[308px] bg-[#0b121e]/94 border border-white/14 rounded-xl p-3.5 text-slate-100 pointer-events-auto select-none"
    >
      {/* Header + Progress Count */}
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
        <div>
          <h2 className="font-display text-sm font-bold text-white leading-tight">
            Comprendre le char à voile
          </h2>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Atelier interactif · {completedCount}/{NOVICE_LESSONS.length} acquis
          </div>
        </div>
        {completedCount > 0 && (
          <button
            type="button"
            onClick={onResetProgress}
            title="Recommencer les 5 étapes"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* 5 Step Tabs */}
      <div className="mt-2.5 grid grid-cols-5 gap-1">
        {NOVICE_LESSONS.map((item) => {
          const active = item.id === activeLessonId;
          const done = completedLessons[item.id];
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectLesson(item.id)}
              title={item.shortTitle}
              className={`py-1.5 rounded-lg text-[11px] font-mono-tabular font-semibold border transition-colors cursor-pointer flex items-center justify-center gap-0.5 ${
                active
                  ? 'bg-sky-400 text-slate-950 border-sky-400'
                  : done
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                    : 'bg-slate-900 text-slate-400 border-white/10 hover:text-white'
              }`}
            >
              {done && !active ? (
                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
              ) : (
                item.num
              )}
            </button>
          );
        })}
      </div>

      {/* Active Lesson Content */}
      <div className="mt-3 space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-xs font-semibold text-sky-300 leading-snug">{lesson.title}</h3>
          {isDone && (
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-400 shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              Acquis
            </span>
          )}
        </div>

        <p className="text-[11px] text-slate-300 leading-relaxed">{lesson.principle}</p>

        {/* Live Contextual Feedback Strip */}
        <div
          className={`px-2.5 py-2 rounded-lg border text-[11px] leading-snug ${
            feedback.tone === 'good'
              ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
              : feedback.tone === 'warn'
                ? 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                : 'bg-slate-900/90 border-white/10 text-slate-200'
          }`}
        >
          {feedback.text}
        </div>

        {/* Interactive Goal & 1-Click Demonstration Action */}
        <div className="pt-1 space-y-2">
          <div className="text-[11px] text-slate-300">
            <span className="font-semibold text-white">À essayer : </span>
            {lesson.goalText}
          </div>

          <div className="flex items-center gap-1.5">
            {lesson.actionLabel && (
              <button
                type="button"
                onClick={() => onRunLessonAction(lesson.id)}
                className="flex-1 py-1.5 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/15 text-[11px] font-semibold text-sky-200 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                {lesson.id === 'wind_allures' && <Compass className="w-3.5 h-3.5" aria-hidden="true" />}
                {lesson.id === 'sheet_trim' && <Sliders className="w-3.5 h-3.5" aria-hidden="true" />}
                {lesson.id === 'turns' && <Wind className="w-3.5 h-3.5" aria-hidden="true" />}
                {lesson.id === 'heel_gust' && <Zap className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />}
                {lesson.id === 'safety_stop' && <Shield className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />}
                {lesson.actionLabel}
              </button>
            )}

            {nextLesson && (
              <button
                type="button"
                onClick={() => onSelectLesson(nextLesson.id)}
                className={`py-1.5 px-3 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors shrink-0 ${
                  isDone
                    ? 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10'
                }`}
              >
                Suivant
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* All Completed -> Invite to École de Sport */}
        {allCompleted && (
          <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
            <span className="text-[11px] text-emerald-300 font-medium">
              Bases techniques validées !
            </span>
            <button
              type="button"
              onClick={onSwitchToSport}
              className="px-2.5 py-1 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
            >
              Ouvrir École de Sport
            </button>
          </div>
        )}
      </div>

      {/* Ultra-simple 3-button Wind Strength Selector (zero sliders!) */}
      <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between gap-2">
        <span className="text-[11px] text-slate-400">Force du vent</span>
        <div className="flex items-center gap-1">
          {WIND_PRESETS.map((p) => {
            const active = Math.abs(wind.speedKts - p.kts) <= 2;
            return (
              <button
                key={p.label}
                type="button"
                onClick={() => onQuickWindPreset(p.kts)}
                className={`px-2 py-1 rounded-md text-[10px] font-semibold cursor-pointer transition-colors ${
                  active
                    ? 'bg-sky-400 text-slate-950'
                    : 'bg-slate-900 text-slate-300 border border-white/10 hover:text-white'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
};
