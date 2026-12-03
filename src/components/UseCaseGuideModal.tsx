import React from 'react';
import {
  FlaskConical,
  Footprints,
  Gauge,
  GraduationCap,
  Play,
  Shield,
  Trophy,
  X,
} from 'lucide-react';
import type { ScenarioPresetId } from '../sim/types';

interface UseCaseGuideModalProps {
  open: boolean;
  onClose: () => void;
  onLaunchScenario: (id: ScenarioPresetId) => void;
}

const SCENARIOS: Array<{
  id: ScenarioPresetId;
  icon: React.ReactNode;
  chapter: string;
  title: string;
  detail: string;
  actionLabel: string;
}> = [
  {
    id: 'tuto_pilotage',
    icon: <GraduationCap className="w-4 h-4 text-emerald-400" aria-hidden="true" />,
    chapter: 'Version Novice (Light)',
    title: 'Découverte technique en 5 étapes sans surcharge de réglages',
    detail:
      'Idéal pour comprendre comment un char à voile avance, border/choquer, virer, gérer une risée et s’arrêter face au vent avec 3 vues simples.',
    actionLabel: 'Ouvrir Parcours Novice',
  },
  {
    id: 'nelly_rafale',
    icon: <Shield className="w-4 h-4 text-amber-400" aria-hidden="true" />,
    chapter: 'École de Sport · NELLY',
    title: 'Démonstration anti-chavirage en gros plan (Vue 7 Roue)',
    detail:
      'Simulez un débutant crispé sur l’écoute dans un grain : le boîtier NELLY bippe puis largue automatiquement la voile avant le chavirage.',
    actionLabel: 'Tester NELLY sous rafale',
  },
  {
    id: 'course_chrono',
    icon: <Trophy className="w-4 h-4 text-sky-300" aria-hidden="true" />,
    chapter: 'École de Sport · Course',
    title: 'Parcours Banane / Triangle / SailGP, Départ Lancé OCS & Ghost 3D',
    detail:
      'Entraînement virtuel de régate avec Ghost 3D, examen sans aide, ou création libre de parcours sur la plage en mode Directeur.',
    actionLabel: 'Lancer une manche',
  },
  {
    id: 'karting_f50',
    icon: <Gauge className="w-4 h-4 text-rose-400" aria-hidden="true" />,
    chapter: 'École de Sport · Haute vitesse',
    title: 'Aile Rigide F50 sur Circuit Karting (Bitume haute vitesse)',
    detail:
      'Essayez le CVBM Aile F50 à 2 éléments rigides sur l’asphalte du Circuit Karting (grip max, vibreurs) ou affrontez le Grain & Pluie 3D à Lestrevet.',
    actionLabel: 'Rouler en F50 sur Karting',
  },
  {
    id: 'moniteur_pieton',
    icon: <Footprints className="w-4 h-4 text-violet-300" aria-hidden="true" />,
    chapter: 'École de Sport · Moniteur FFCV',
    title: 'Préparation CQP/BPJEPS + Marcher sur la plage autour du char élève',
    detail:
      'Placez la zone d’arrêt et les plots, vérifiez l’audit FFCV, puis passez en Mode Piéton (Z/Q/S/D) pour observer un char élève IA et évaluer les 5 critères.',
    actionLabel: 'Ouvrir Studio Moniteur',
  },
  {
    id: 'rd_atelier',
    icon: <FlaskConical className="w-4 h-4 text-sky-400" aria-hidden="true" />,
    chapter: 'École de Sport · Atelier R&D',
    title: 'Châssis 20PEM/10PEM, Bordure, Tire-bôme, Pression & Polaire',
    detail:
      'Inspectez le char en Vue 5 Atelier 360°, réglez le gréement finement, comparez la courbe polaire et les vecteurs de forces en Newtons.',
    actionLabel: 'Ouvrir l’Atelier R&D',
  },
];

export const UseCaseGuideModal: React.FC<UseCaseGuideModalProps> = ({
  open,
  onClose,
  onLaunchScenario,
}) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-modal-title"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#060a12]/80 p-4"
    >
      <div className="w-full max-w-4xl max-h-[88vh] overflow-y-auto bg-[#0d1626] border border-white/15 rounded-2xl p-6 text-slate-100">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/10">
          <div>
            <h2
              id="guide-modal-title"
              className="font-display text-xl font-bold text-white"
            >
              Deux niveaux d’accès : Mode Novice (Light) &amp; École de Sport
            </h2>
            <p className="mt-1 text-sm text-slate-300">
              Commencez en Mode Novice pour comprendre les bases techniques du char à voile, puis
              basculez à tout moment vers l’École de Sport pour les entraînements virtuels complets.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le guide"
            className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Concise Controls & Shortcuts Cheat Sheet */}
        <div className="mt-4 pb-4 border-b border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div>
            <div className="font-semibold text-sky-300 mb-1">Palonnier &amp; Écoute</div>
            <p className="text-slate-300 leading-relaxed">
              Direction : <strong className="text-white">Q / D</strong>,{' '}
              <strong className="text-white">← / →</strong> ou glisser sur la plage (Toucher{' '}
              <strong className="text-white">Doux / Fin / Direct</strong>). Écoute :{' '}
              <strong className="text-white">Rail vertical à droite</strong>, molette,{' '}
              <strong className="text-white">↑ / ↓</strong>,{' '}
              <strong className="text-white">Suivi souris [T]</strong> ou{' '}
              <strong className="text-white">[X]</strong> pour tout choquer.
            </p>
          </div>
          <div>
            <div className="font-semibold text-amber-300 mb-1">Les 8 Vues Caméras (1–7 + Piéton)</div>
            <p className="text-slate-300 leading-relaxed">
              <strong className="text-white">1 Haute</strong> (GTA),{' '}
              <strong className="text-white">2 Char</strong>,{' '}
              <strong className="text-white">3 Pilote</strong> (clic droit regard +{' '}
              <strong className="text-white">[G]</strong> coup d’œil voile),{' '}
              <strong className="text-white">4 Dessus</strong>,{' '}
              <strong className="text-white">5 Atelier 360°</strong>,{' '}
              <strong className="text-white">6 Satellite 360°</strong>,{' '}
              <strong className="text-white">7 Roue/NELLY</strong> +{' '}
              <strong className="text-white">Mode Piéton</strong>.
            </p>
          </div>
          <div>
            <div className="font-semibold text-emerald-300 mb-1">Raccourcis utiles</div>
            <p className="text-slate-300 leading-relaxed">
              <strong className="text-white">[B]</strong> Carte Plage &amp; GPS ·{' '}
              <strong className="text-white">[H]</strong> Masquer HUD/Panneau ·{' '}
              <strong className="text-white">[P]</strong> Pause ·{' '}
              <strong className="text-white">[Entrée / R]</strong> Redresser / Replacer le char ·{' '}
              <strong className="text-white">[C]</strong> Caméra suivante.
            </p>
          </div>
        </div>

        {/* 6 Interactive Launchable Scenarios */}
        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {SCENARIOS.map((sc) => (
            <div
              key={sc.id}
              className="flex flex-col justify-between p-4 rounded-xl bg-[#121e33] border border-white/10"
            >
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  {sc.icon}
                  <span>{sc.chapter}</span>
                </div>
                <div className="mt-1 text-sm font-semibold text-white">{sc.title}</div>
                <p className="mt-1 text-xs text-slate-300 leading-relaxed">{sc.detail}</p>
              </div>
              <div className="mt-3.5">
                <button
                  type="button"
                  onClick={() => {
                    onLaunchScenario(sc.id);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-lg transition-colors cursor-pointer"
                >
                  <Play className="w-3 h-3" aria-hidden="true" />
                  {sc.actionLabel}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
