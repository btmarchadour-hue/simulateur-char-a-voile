import React from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Flame,
  Flag,
  Ghost,
  Home,
  LogIn,
  Navigation,
  RotateCcw,
  Share2,
  Square,
  Timer,
  Trophy,
  Zap,
} from 'lucide-react';
import type { GhostMode } from '../sim/ghostReference';
import type { AppUiMode } from '../sim/mobileMotion';
import {
  computeChronoMedal,
  computeSpeed30Medal,
  getCourseMedalTargets,
  getMedalLabel,
  type MedalTier,
} from '../sim/leaderboard';
import type { CourseMark, SimTelemetry } from '../sim/types';
import type { QuickCourseMode } from './WelcomeOverlay';

export interface RaceMilestoneFlash {
  id: number;
  title: string;
  subtitle?: string;
  tone: 'emerald' | 'amber' | 'sky';
}

export interface FreeLapFinishSummary {
  courseName: string;
  lapNumber: number;
  lapTimeSec: number;
  peakSpeedKmh: number;
}

export interface SpeedRunLiveState {
  active: boolean;
  remainingSec: number;
  peakSpeedKmh: number;
}

export interface SpeedRunFinishSummary {
  peakSpeedKmh: number;
  isNewBest: boolean;
  bestSpeedKmh: number;
  windKts: number;
}

interface RaceChronoOverlayProps {
  uiMode: AppUiMode;
  telemetry: SimTelemetry;
  courseMode: QuickCourseMode;
  courseName: string;
  isDailyChallengeRun: boolean;
  courseMarks: CourseMark[];
  peakSpeedKmh: number;
  isNewBest: boolean;
  milestoneFlash: RaceMilestoneFlash | null;
  freeLapFinish: FreeLapFinishSummary | null;
  speedRunLive: SpeedRunLiveState;
  speedRunFinish: SpeedRunFinishSummary | null;
  twoWheelActiveSec: number;
  bestTwoWheelSec: number;
  clubSignedIn: boolean;
  clubAuthBusy: boolean;
  clubAuthError: string | null;
  clubPublishStatus: string | null;
  shareFeedback: string | null;
  onShareResult: (kind: 'chrono' | 'speed30') => void;
  onOpenLeaderboard: (tab: 'daily' | 'chrono' | 'speed30' | 'twowheel') => void;
  onSignInAndPublish: () => void;
  onRestartChrono: () => void;
  onStopChrono: () => void;
  onRestartSpeedRun: () => void;
  onStopSpeedRun: () => void;
  onDismissFreeFinish: () => void;
  onStartChronoFromFree: () => void;
  onOpenWelcome: () => void;
  ghostMode?: GhostMode;
  hasPersonalGhost?: boolean;
  onCycleGhostMode?: () => void;
}

export function formatChrono(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const centis = Math.floor((safe - Math.floor(safe)) * 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

/** Crisp SVG checkered racing ribbon (zero external images, instant visual cue) */
const CheckeredRibbon: React.FC = () => (
  <div
    className="w-full h-3.5 overflow-hidden"
    aria-hidden="true"
    style={{
      backgroundImage:
        'conic-gradient(#f8fafc 90deg, #0f172a 90deg 180deg, #f8fafc 180deg 270deg, #0f172a 270deg)',
      backgroundSize: '14px 14px',
    }}
  />
);

const MedalBanner: React.FC<{ medal: MedalTier; hint?: string }> = ({ medal, hint }) => {
  const styles: Record<MedalTier, string> = {
    gold: 'bg-amber-400/20 border-amber-400/60 text-amber-200',
    silver: 'bg-slate-200/18 border-slate-300/50 text-slate-100',
    bronze: 'bg-orange-400/20 border-orange-400/55 text-orange-200',
    none: 'bg-slate-800/80 border-white/15 text-slate-300',
  };
  return (
    <div
      className={`mt-2.5 inline-flex flex-col items-center rounded-xl border px-3.5 py-1.5 ${styles[medal]}`}
    >
      <div className="flex items-center gap-1.5 text-xs font-extrabold tracking-wide uppercase">
        <Award className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{getMedalLabel(medal)}</span>
      </div>
      {hint && <div className="text-[10px] opacity-85 mt-0.5">{hint}</div>}
    </div>
  );
};

export const RaceChronoOverlay: React.FC<RaceChronoOverlayProps> = ({
  uiMode,
  telemetry,
  courseMode,
  courseName,
  isDailyChallengeRun,
  courseMarks,
  peakSpeedKmh,
  isNewBest,
  milestoneFlash,
  freeLapFinish,
  speedRunLive,
  speedRunFinish,
  twoWheelActiveSec,
  bestTwoWheelSec,
  clubSignedIn,
  clubAuthBusy,
  clubAuthError,
  clubPublishStatus,
  shareFeedback,
  onShareResult,
  onOpenLeaderboard,
  onSignInAndPublish,
  onRestartChrono,
  onStopChrono,
  onRestartSpeedRun,
  onStopSpeedRun,
  onDismissFreeFinish,
  onStartChronoFromFree,
  onOpenWelcome,
  ghostMode = 'reference',
  hasPersonalGhost = false,
  onCycleGhostMode,
}) => {
  const { race } = telemetry;

  // 1. Timed Race Countdown (3 - 2 - 1) — shown on BOTH Mobile & PC
  if (race.phase === 'countdown') {
    const countNum = Math.max(1, Math.ceil(race.countdownSec));
    const lightIdx = countNum === 3 ? 1 : countNum === 2 ? 2 : 3;
    return (
      <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 pointer-events-none text-center select-none px-4">
        <div className="bg-[#0b121e]/94 border border-sky-400/45 rounded-2xl px-8 py-5 shadow-2xl">
          <div className="text-[11px] font-bold tracking-wide text-sky-300">
            {isDailyChallengeRun ? 'Défi du Jour · ' : ''}
            {courseName} · {race.totalLaps} {race.totalLaps > 1 ? 'tours' : 'tour'}
          </div>
          {/* Classic 3-light start gantry */}
          <div className="flex items-center justify-center gap-2.5 my-2.5" aria-hidden="true">
            {[1, 2, 3].map((dot) => (
              <span
                key={dot}
                className={`w-3.5 h-3.5 rounded-full border transition-colors ${
                  dot <= lightIdx
                    ? countNum === 1
                      ? 'bg-amber-400 border-amber-200 shadow-[0_0_10px_rgba(251,191,36,0.85)]'
                      : 'bg-rose-500 border-rose-300 shadow-[0_0_10px_rgba(244,63,94,0.75)]'
                    : 'bg-slate-800 border-white/15'
                }`}
              />
            ))}
          </div>
          <div className="font-display font-mono-tabular text-6xl font-extrabold text-white leading-none">
            {countNum}
          </div>
          <div className="text-xs text-slate-300 mt-2">Prêt au départ…</div>
        </div>
      </div>
    );
  }

  // 2. Unmistakable Checkered-Flag Timed Race Finish Screen (BOTH Mobile & PC)
  if (race.phase === 'finished') {
    const medal = computeChronoMedal(courseMode, race.totalLaps, race.elapsedSec);
    const targets = getCourseMedalTargets(courseMode, race.totalLaps);
    const nextHint =
      medal === 'gold'
        ? 'Temps de référence Or décroché !'
        : medal === 'silver'
          ? `Or à ${formatChrono(targets.goldSec)}`
          : medal === 'bronze'
            ? `Argent à ${formatChrono(targets.silverSec)}`
            : `Bronze à ${formatChrono(targets.bronzeSec)}`;

    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/70 p-4 pointer-events-auto select-none">
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Arrivée de la course"
          className="w-full max-w-[376px] max-h-[92dvh] overflow-y-auto bg-[#0b121e] border border-emerald-400/45 rounded-2xl text-slate-100 shadow-2xl"
        >
          <CheckeredRibbon />

          <div className="p-5">
            <div className="text-center">
              <div className="inline-flex items-center gap-2 text-emerald-300 text-xs font-bold tracking-wide">
                <Flag className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {isDailyChallengeRun ? 'Défi du Jour · ' : ''}
                  {courseName} · {race.totalLaps} {race.totalLaps > 1 ? 'tours' : 'tour'}
                </span>
              </div>

              <h2 className="font-display text-3xl font-extrabold text-white tracking-tight mt-1">
                ARRIVÉE !
              </h2>

              <MedalBanner medal={medal} hint={nextHint} />

              {isNewBest && (
                <div className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-amber-300">
                  <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                  Nouveau record personnel battu
                </div>
              )}
            </div>

            {/* Hero Total Time */}
            <div className="my-3.5 py-3 rounded-xl bg-slate-900/90 border border-white/10 text-center">
              <div className="text-[11px] font-medium text-slate-400">Temps final</div>
              <div className="font-display font-mono-tabular text-4xl font-extrabold text-white mt-0.5 leading-none">
                {formatChrono(race.elapsedSec)}
              </div>
              {race.penaltySec > 0 && (
                <div className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-orange-300">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Dont +{race.penaltySec} s de pénalité ISRR (Zone Orange)
                </div>
              )}
            </div>

            {/* 3 Clean Tabular Stats */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-slate-900/80 border border-white/8 py-2 px-1.5">
                <div className="text-[10px] text-slate-400">Dernier tour</div>
                <div className="font-mono-tabular text-xs font-bold text-sky-300 mt-0.5">
                  {race.lastLapSec !== null ? formatChrono(race.lastLapSec) : '—'}
                </div>
              </div>
              <div className="rounded-xl bg-slate-900/80 border border-white/8 py-2 px-1.5">
                <div className="text-[10px] text-slate-400">Record</div>
                <div className="font-mono-tabular text-xs font-bold text-emerald-300 mt-0.5">
                  {race.bestTimeSec !== null ? formatChrono(race.bestTimeSec) : '—'}
                </div>
              </div>
              <div className="rounded-xl bg-slate-900/80 border border-white/8 py-2 px-1.5">
                <div className="text-[10px] text-slate-400">Pointe</div>
                <div className="font-mono-tabular text-xs font-bold text-amber-300 mt-0.5">
                  {peakSpeedKmh.toFixed(0)} km/h
                </div>
              </div>
            </div>

            {/* Automatic Club Publishing Status */}
            <div className="mt-3">
              {clubSignedIn ? (
                <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/35 px-3 py-2 text-center text-[11px] font-bold text-emerald-200 flex items-center justify-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
                  <span>{clubPublishStatus || 'Publié automatiquement au classement du club !'}</span>
                </div>
              ) : (
                <div className="rounded-xl bg-amber-400/12 border border-amber-400/35 p-2.5 text-center space-y-2">
                  <div className="text-[11px] text-amber-200 font-medium leading-snug">
                    Temps sauvegardé · Connecte Google 1 seule fois pour publier automatiquement toutes tes courses :
                  </div>
                  <button
                    type="button"
                    onClick={onSignInAndPublish}
                    disabled={clubAuthBusy}
                    className="w-full min-h-[40px] py-2 px-3 rounded-xl bg-white hover:bg-slate-100 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60"
                  >
                    <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                    {clubAuthBusy ? 'Connexion en cours…' : 'Activer la publication auto (Google)'}
                  </button>
                </div>
              )}
              {clubAuthError && (
                <div className="mt-1.5 text-center text-[11px] font-medium text-rose-300">
                  {clubAuthError}
                </div>
              )}
              {shareFeedback && (
                <div className="mt-1.5 text-center text-[11px] font-semibold text-sky-300">
                  {shareFeedback}
                </div>
              )}
            </div>

            {/* Clear 44px+ Action Buttons */}
            <div className="mt-3.5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => onShareResult('chrono')}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Share2 className="w-4 h-4" aria-hidden="true" />
                Partager le défi (WhatsApp)
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onRestartChrono}
                  className="min-h-[44px] py-2 px-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Refaire
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLeaderboard(isDailyChallengeRun ? 'daily' : 'chrono')}
                  className="min-h-[44px] py-2 px-3 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 text-amber-200 font-bold text-xs border border-amber-400/45 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                  Classement
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onStopChrono}
                  className="min-h-[40px] py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-xs border border-white/10 cursor-pointer transition-colors"
                >
                  Continuer libre
                </button>
                <button
                  type="button"
                  onClick={onOpenWelcome}
                  className="min-h-[40px] py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-xs border border-white/10 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Home className="w-3.5 h-3.5" aria-hidden="true" />
                  Parcours
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 2B. Speed Run 30s Finish Screen
  if (speedRunFinish) {
    const medal = computeSpeed30Medal(speedRunFinish.peakSpeedKmh);
    const nextHint =
      medal === 'gold'
        ? 'Pointe Or (≥ 60 km/h) atteinte !'
        : medal === 'silver'
          ? 'Or à 60 km/h'
          : medal === 'bronze'
            ? 'Argent à 48 km/h'
            : 'Bronze à 36 km/h';

    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/70 p-4 pointer-events-auto select-none">
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Fin du Run Vitesse 30 secondes"
          className="w-full max-w-[370px] bg-[#0b121e] border border-sky-400/45 rounded-2xl overflow-hidden text-slate-100 shadow-2xl"
        >
          <CheckeredRibbon />
          <div className="p-5 text-center">
            <div className="inline-flex items-center gap-1.5 text-sky-300 text-xs font-bold">
              <Zap className="w-4 h-4" aria-hidden="true" />
              <span>Chasse à la Vitesse · 30 secondes</span>
            </div>
            <h2 className="font-display text-3xl font-extrabold text-white mt-1">
              RUN TERMINÉ !
            </h2>

            <MedalBanner medal={medal} hint={nextHint} />

            {speedRunFinish.isNewBest && (
              <div className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-amber-300">
                <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                Nouveau record personnel de pointe !
              </div>
            )}

            <div className="my-3.5 py-3 rounded-xl bg-slate-900/90 border border-white/10">
              <div className="text-[11px] font-medium text-slate-400">Vitesse de pointe</div>
              <div className="font-display font-mono-tabular text-4xl font-extrabold text-white mt-0.5 leading-none">
                {speedRunFinish.peakSpeedKmh.toFixed(1)}{' '}
                <span className="text-lg font-bold text-sky-300">km/h</span>
              </div>
              <div className="text-[11px] text-slate-400 mt-1.5">
                Record perso : <strong className="text-emerald-300">{speedRunFinish.bestSpeedKmh.toFixed(1)} km/h</strong> · Vent {Math.round(speedRunFinish.windKts)} nds
              </div>
            </div>

            {clubSignedIn ? (
              <div className="mb-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/35 px-3 py-2 text-[11px] font-bold text-emerald-200 flex items-center justify-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
                <span>{clubPublishStatus || 'Publié automatiquement au classement du club !'}</span>
              </div>
            ) : (
              <div className="mb-2.5 rounded-xl bg-amber-400/12 border border-amber-400/35 p-2.5 space-y-2">
                <div className="text-[11px] text-amber-200 font-medium">
                  Connecte Google 1 seule fois pour publier automatiquement toutes tes courses :
                </div>
                <button
                  type="button"
                  onClick={onSignInAndPublish}
                  disabled={clubAuthBusy}
                  className="w-full min-h-[40px] py-2 px-3 rounded-xl bg-white hover:bg-slate-100 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  {clubAuthBusy ? 'Connexion…' : 'Activer la publication auto (Google)'}
                </button>
              </div>
            )}

            {clubAuthError && (
              <div className="mb-2 text-[11px] font-medium text-rose-300">{clubAuthError}</div>
            )}

            {shareFeedback && (
              <div className="mb-2 text-[11px] font-semibold text-sky-300">{shareFeedback}</div>
            )}

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => onShareResult('speed30')}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Share2 className="w-4 h-4" aria-hidden="true" />
                Partager ma pointe (WhatsApp)
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onRestartSpeedRun}
                  className="min-h-[44px] py-2 px-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Relancer 30s
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLeaderboard('speed30')}
                  className="min-h-[44px] py-2 px-3 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 text-amber-200 font-bold text-xs border border-amber-400/45 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                  Classement
                </button>
              </div>
              <button
                type="button"
                onClick={onStopSpeedRun}
                className="w-full min-h-[40px] py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs border border-white/10 cursor-pointer"
              >
                Continuer libre
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 3. Free-Practice Buoy Course Lap Completed Card (when riding Test 2/3 bouées without Chrono!)
  if (freeLapFinish) {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-4 pointer-events-auto select-none">
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Parcours terminé"
          className="w-full max-w-[340px] bg-[#0b121e] border border-sky-400/45 rounded-2xl overflow-hidden text-slate-100 shadow-2xl"
        >
          <CheckeredRibbon />
          <div className="p-5 text-center">
            <div className="inline-flex items-center gap-1.5 text-sky-300 text-xs font-bold">
              <Flag className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {freeLapFinish.courseName} · Tour {freeLapFinish.lapNumber}
              </span>
            </div>
            <h2 className="font-display text-2xl font-extrabold text-white mt-1">
              PARCOURS TERMINÉ !
            </h2>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-slate-900/90 border border-white/10 py-2.5 px-2">
                <div className="text-[10px] text-slate-400">Temps du tour</div>
                <div className="font-mono-tabular text-lg font-extrabold text-white mt-0.5">
                  {formatChrono(freeLapFinish.lapTimeSec)}
                </div>
              </div>
              <div className="rounded-xl bg-slate-900/90 border border-white/10 py-2.5 px-2">
                <div className="text-[10px] text-slate-400">Vitesse max</div>
                <div className="font-mono-tabular text-lg font-extrabold text-amber-300 mt-0.5">
                  {Math.round(freeLapFinish.peakSpeedKmh)} km/h
                </div>
              </div>
            </div>

            {/* Auto-publish status on free-loop finishes too! */}
            <div className="mt-3">
              {clubSignedIn ? (
                <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/35 px-3 py-1.5 text-[11px] font-bold text-emerald-200 flex items-center justify-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
                  <span>{clubPublishStatus || 'Tour publié automatiquement au club !'}</span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onSignInAndPublish}
                  disabled={clubAuthBusy}
                  className="w-full min-h-[38px] py-1.5 px-3 rounded-xl bg-white hover:bg-slate-100 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  {clubAuthBusy ? 'Connexion…' : 'Activer la publication auto (Google)'}
                </button>
              )}
            </div>

            <div className="mt-3 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => onOpenLeaderboard('chrono')}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/45 text-amber-200 font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Trophy className="w-4 h-4" aria-hidden="true" />
                Voir le classement du club
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onStartChronoFromFree}
                  className="min-h-[44px] py-2 px-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Timer className="w-3.5 h-3.5" aria-hidden="true" />
                  Mode Chrono
                </button>
                <button
                  type="button"
                  onClick={onDismissFreeFinish}
                  className="min-h-[44px] py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-xs border border-white/10 cursor-pointer transition-colors"
                >
                  Refaire un tour
                </button>
              </div>
              <button
                type="button"
                onClick={onOpenWelcome}
                className="w-full min-h-[40px] py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs border border-white/10 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Home className="w-3.5 h-3.5" aria-hidden="true" />
                Parcours
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 4. Brief non-blocking racing milestone flash ("TOP DÉPART !", "BOUÉE VALIDÉE -0.8s", "DERNIER TOUR !")
  const flashBanner = milestoneFlash ? (
    <div
      key={milestoneFlash.id}
      className="fixed inset-x-0 top-[106px] sm:top-[146px] z-25 flex justify-center pointer-events-none px-4 select-none"
    >
      <div
        className={`rounded-xl px-5 py-2 border shadow-xl text-center ${
          milestoneFlash.tone === 'emerald'
            ? 'bg-emerald-500 text-slate-950 border-emerald-300'
            : milestoneFlash.tone === 'amber'
              ? 'bg-amber-400 text-slate-950 border-amber-200'
              : 'bg-[#0b121e]/92 text-white border-sky-400/50'
        }`}
      >
        <div className="font-display text-base sm:text-lg font-extrabold tracking-wide leading-tight">
          {milestoneFlash.title}
        </div>
        {milestoneFlash.subtitle && (
          <div
            className={`text-[11px] font-semibold mt-0.5 ${
              milestoneFlash.tone === 'sky' ? 'text-sky-300' : 'text-slate-900'
            }`}
          >
            {milestoneFlash.subtitle}
          </div>
        )}
      </div>
    </div>
  ) : null;

  // 4B. Live Speed Run 30s compact top-center pill (works on Mobile & PC with zero clutter)
  const speedRunBanner = speedRunLive.active ? (
    <div
      className={`fixed left-1/2 -translate-x-1/2 z-20 pointer-events-auto select-none ${
        uiMode === 'mobile' ? 'top-[66px]' : 'top-[98px]'
      }`}
    >
      <div className="inline-flex items-center gap-2.5 rounded-xl bg-[#0b121e]/92 border border-sky-400/50 px-3.5 py-1.5 text-white shadow-lg">
        <Zap className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
        <span
          className={`font-display font-mono-tabular text-base font-extrabold ${
            speedRunLive.remainingSec <= 5 ? 'text-amber-300' : 'text-white'
          }`}
        >
          {speedRunLive.remainingSec.toFixed(1)}s
        </span>
        <span className="w-px h-4 bg-white/15" aria-hidden="true" />
        <span className="text-xs font-bold text-sky-300 font-mono-tabular">
          Max {speedRunLive.peakSpeedKmh.toFixed(1)} km/h
        </span>
        <button
          type="button"
          onClick={onStopSpeedRun}
          title="Arrêter le Run 30s"
          className="p-1 rounded-md bg-rose-500/20 hover:bg-rose-500/35 text-rose-300 cursor-pointer"
        >
          <Square className="w-3 h-3" aria-hidden="true" />
        </button>
      </div>
    </div>
  ) : null;

  // 4C. Ephemeral 2-Wheel Balance Streak Pill (ONLY visible while windward wheel is lifted!)
  const twoWheelGauge =
    twoWheelActiveSec >= 0.45 && !telemetry.capsized ? (
      <div className="fixed bottom-[96px] sm:bottom-[104px] left-1/2 -translate-x-1/2 z-20 pointer-events-none select-none">
        <div className="inline-flex items-center gap-2 rounded-xl bg-[#0b121e]/90 border border-orange-400/55 px-3.5 py-1.5 shadow-xl">
          <Flame className="w-4 h-4 text-orange-400 shrink-0" aria-hidden="true" />
          <span className="text-[11px] font-bold text-orange-200 uppercase tracking-wide">
            2 Roues
          </span>
          <span className="font-display font-mono-tabular text-base font-extrabold text-white">
            {twoWheelActiveSec.toFixed(1)}s
          </span>
          {bestTwoWheelSec > 0 && (
            <span className="text-[10px] font-mono-tabular text-slate-400 border-l border-white/15 pl-2">
              Rec {bestTwoWheelSec.toFixed(1)}s
            </span>
          )}
        </div>
      </div>
    ) : null;

  // 4D. Live ISRR-2019 Orange-Zone Referee Banner (Violation alert OR clean Zone Orange entry cue)
  const isrrBanner = telemetry.isrrAlert ? (
    <div
      role="alert"
      className={`fixed left-1/2 -translate-x-1/2 z-25 pointer-events-none select-none px-3 ${
        uiMode === 'mobile' ? 'top-[108px]' : 'top-[146px]'
      }`}
    >
      <div className="inline-flex items-center gap-2 rounded-xl bg-rose-950/95 border border-orange-400/75 px-3.5 py-2 text-white shadow-xl">
        <AlertTriangle className="w-4 h-4 text-orange-400 shrink-0" aria-hidden="true" />
        <span className="text-xs font-extrabold tracking-tight leading-tight">
          {telemetry.isrrAlert.message}
        </span>
      </div>
    </div>
  ) : telemetry.inOrangeZoneMarkId ? (
    <div
      className={`fixed left-1/2 -translate-x-1/2 z-20 pointer-events-none select-none px-3 ${
        uiMode === 'mobile' ? 'top-[108px]' : 'top-[146px]'
      }`}
    >
      <div className="inline-flex items-center gap-2 rounded-xl bg-orange-950/90 border border-orange-400/60 px-3 py-1.5 text-orange-100 shadow-lg">
        <Flag className="w-3.5 h-3.5 text-orange-400 shrink-0" aria-hidden="true" />
        <span className="text-[11px] font-bold tracking-wide">
          Zone Orange ISRR · Ne coupe pas la ligne orange/bleue
        </span>
      </div>
    </div>
  ) : null;

  // On Mobile during active running (or idle), MobileHud already renders the compact buoy direction + mini-track
  if (uiMode === 'mobile' || race.phase !== 'running') {
    return (
      <>
        {speedRunBanner}
        {isrrBanner}
        {twoWheelGauge}
        {flashBanner}
      </>
    );
  }

  // 5. Desktop PC Active Running Chrono Strip (top-center under camera bar)
  const targetMark = courseMarks[race.nextMarkIndex] ?? courseMarks[0];
  let distM = 0;
  let relBearingDeg = 0;
  if (targetMark) {
    const dx = targetMark.x - telemetry.x;
    const dz = targetMark.z - telemetry.z;
    distM = Math.hypot(dx, dz);
    const targetBearingDeg = (Math.atan2(dx, -dz) * 180) / Math.PI;
    relBearingDeg = ((targetBearingDeg - telemetry.headingDeg + 540) % 360) - 180;
  }

  return (
    <>
      <div
        aria-label="Chronomètre de tour"
        className="fixed top-[98px] left-1/2 -translate-x-1/2 z-15 pointer-events-auto select-none"
      >
        <div className="flex items-center gap-3 bg-[#0b121e]/94 border border-emerald-400/35 rounded-xl px-3.5 py-1.5 text-slate-100 shadow-lg">
          {/* Live Chrono */}
          <div className="flex items-center gap-1.5">
            <Timer className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
            <span className="font-display font-mono-tabular text-lg font-bold text-white tracking-tight">
              {formatChrono(race.elapsedSec)}
            </span>
            {race.penaltySec > 0 && (
              <span className="text-[10px] font-mono-tabular font-extrabold text-orange-300 bg-orange-500/20 border border-orange-400/40 rounded px-1.5 py-0.5">
                +{race.penaltySec}s ISRR
              </span>
            )}
          </div>

          <div className="w-px h-5 bg-white/12" />

          {/* Lap Counter */}
          <div className="flex items-center gap-1.5 text-xs">
            <Flag className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-hidden="true" />
            <span className="font-semibold text-slate-200 whitespace-nowrap">
              Tour{' '}
              <strong className="font-mono-tabular text-white">
                {race.currentLap}/{race.totalLaps}
              </strong>
            </span>
          </div>

          {/* Next Mark Direction & Distance */}
          {targetMark && (
            <>
              <div className="w-px h-5 bg-white/12" />
              <div className="flex items-center gap-1.5 text-xs">
                <Navigation
                  className="w-3.5 h-3.5 text-emerald-300 shrink-0 transition-transform duration-75"
                  style={{ transform: `rotate(${relBearingDeg}deg)` }}
                  aria-hidden="true"
                />
                <span className="text-slate-200 font-medium whitespace-nowrap max-w-[125px] truncate">
                  {targetMark.label}
                </span>
                <span className="font-mono-tabular text-emerald-300 font-bold whitespace-nowrap">
                  {Math.round(distM)} m
                </span>
              </div>
            </>
          )}

          {/* Record Reference if available */}
          {race.bestTimeSec !== null && (
            <>
              <div className="hidden md:block w-px h-5 bg-white/12" />
              <div className="hidden md:flex items-center gap-1 text-[11px] text-amber-300 whitespace-nowrap">
                <Trophy className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span className="font-mono-tabular font-semibold">
                  {formatChrono(race.bestTimeSec)}
                </span>
              </div>
            </>
          )}

          {/* Ghost Mode Toggle */}
          {onCycleGhostMode && (
            <>
              <div className="hidden sm:block w-px h-5 bg-white/12" />
              <button
                type="button"
                onClick={onCycleGhostMode}
                title="Changer le char fantôme (Mon record / Référence moniteur / Off)"
                className={`hidden sm:inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  ghostMode === 'off'
                    ? 'bg-slate-800/80 text-slate-400 hover:text-slate-200'
                    : ghostMode === 'personal' && hasPersonalGhost
                      ? 'bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                      : 'bg-sky-500/20 text-sky-200 hover:bg-sky-500/30'
                }`}
              >
                <Ghost className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {ghostMode === 'off'
                    ? 'Fantôme : Off'
                    : ghostMode === 'personal' && hasPersonalGhost
                      ? 'Fantôme : Mon record'
                      : 'Fantôme : Réf. moniteur'}
                </span>
              </button>
            </>
          )}

          {/* Stop / Restart Controls */}
          <div className="flex items-center gap-1 pl-1">
            <button
              type="button"
              onClick={onRestartChrono}
              title="Relancer le chrono"
              className="p-1 rounded-md bg-slate-800/90 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onStopChrono}
              title="Arrêter le chrono"
              className="p-1 rounded-md bg-rose-500/20 hover:bg-rose-500/35 text-rose-300 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
      {speedRunBanner}
      {isrrBanner}
      {twoWheelGauge}
      {flashBanner}
    </>
  );
};
