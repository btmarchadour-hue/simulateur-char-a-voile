import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  Calendar,
  Flag,
  Flame,
  Gauge,
  LogIn,
  LogOut,
  Play,
  RefreshCw,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  type ClubLeaderboardEntry,
  type DailyChallengeSpec,
  fetchClubLeaderboard,
  getCourseDisplayName,
  getCourseMedalTargets,
  getMedalLabel,
  type LeaderboardMode,
  type LocalClubRecords,
  type MedalTier,
} from '../sim/leaderboard';
import type { QuickCourseMode } from './WelcomeOverlay';
import { formatChrono } from './RaceChronoOverlay';

interface LeaderboardModalProps {
  dailyChallenge: DailyChallengeSpec;
  localRecords: LocalClubRecords;
  clubUser: User | null;
  authBusy: boolean;
  authError: string | null;
  initialTab?: LeaderboardMode;
  initialCourseId?: Exclude<QuickCourseMode, 'free'>;
  initialLaps?: number;
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
  onLaunchDailyChallenge: () => void;
  onLaunchSpeed30: () => void;
  onLaunchCourseChrono: (courseId: Exclude<QuickCourseMode, 'free'>, laps: number) => void;
  onClose: () => void;
}

const COURSE_CHOICES: Array<{ id: Exclude<QuickCourseMode, 'free'>; label: string }> = [
  { id: 'test_2', label: 'Test 2B' },
  { id: 'test_3', label: 'Test 3B' },
  { id: 'banane', label: 'Banane' },
  { id: 'triangle', label: 'Triangle' },
  { id: 'isrr_banane', label: 'ISRR Ban.' },
  { id: 'isrr_trapeze', label: 'ISRR Trap.' },
];

function MedalChip({ medal }: { medal: MedalTier }) {
  if (medal === 'none') return null;
  const styles =
    medal === 'gold'
      ? 'bg-amber-400/20 text-amber-300 border-amber-400/45'
      : medal === 'silver'
        ? 'bg-slate-300/20 text-slate-200 border-slate-300/40'
        : 'bg-orange-400/20 text-orange-300 border-orange-400/45';
  const short = medal === 'gold' ? 'Or' : medal === 'silver' ? 'Argent' : 'Bronze';
  return (
    <span
      className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md border text-[10px] font-bold ${styles}`}
      title={getMedalLabel(medal)}
    >
      <Award className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
      {short}
    </span>
  );
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({
  dailyChallenge,
  localRecords,
  clubUser,
  authBusy,
  authError,
  initialTab = 'daily',
  initialCourseId = 'test_3',
  initialLaps = 2,
  onSignInGoogle,
  onSignOutGoogle,
  onLaunchDailyChallenge,
  onLaunchSpeed30,
  onLaunchCourseChrono,
  onClose,
}) => {
  const [tab, setTab] = useState<LeaderboardMode>(initialTab);
  const [courseId, setCourseId] = useState<Exclude<QuickCourseMode, 'free'>>(initialCourseId);
  const [laps, setLaps] = useState<number>(initialLaps);
  const [entries, setEntries] = useState<ClubLeaderboardEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const activeCategoryKey =
    tab === 'daily'
      ? dailyChallenge.categoryKey
      : tab === 'speed30'
        ? 'speed30'
        : tab === 'twowheel'
          ? 'twowheel'
          : `${courseId}_${laps}`;

  const loadBoard = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const list = await fetchClubLeaderboard(activeCategoryKey, tab);
      setEntries(list);
    } catch {
      setLoadError('Impossible de charger le classement en ligne pour le moment.');
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, [activeCategoryKey, tab]);

  useEffect(() => {
    void loadBoard();
  }, [loadBoard]);

  const chronoTargets =
    tab === 'daily'
      ? {
          goldSec: dailyChallenge.goldSec,
          silverSec: dailyChallenge.silverSec,
          bronzeSec: dailyChallenge.bronzeSec,
        }
      : getCourseMedalTargets(courseId, laps);

  const todayLocal = localRecords.dailyBestByKey[dailyChallenge.dayKey];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-end sm:items-center justify-center p-0 sm:p-4 pointer-events-auto">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Classement du Club CVBM"
        className="w-full max-w-lg max-h-[90dvh] flex flex-col bg-[#0b121e] border-t sm:border border-white/15 rounded-t-3xl sm:rounded-3xl text-slate-100 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="shrink-0 px-5 pt-4 pb-3 border-b border-white/10 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-extrabold text-white flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-400 shrink-0" aria-hidden="true" />
              Classement du Club CVBM
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Temps, records de pointe et défis partagés de Lestrevet
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le classement"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="shrink-0 px-4 pt-3 pb-2 border-b border-white/8 bg-[#080e18]">
          <div className="grid grid-cols-4 gap-1.5">
            {(
              [
                { id: 'daily', label: 'Défi Jour', icon: Calendar },
                { id: 'chrono', label: 'Parcours', icon: Flag },
                { id: 'speed30', label: 'Vitesse 30s', icon: Zap },
                { id: 'twowheel', label: '2 Roues', icon: Flame },
              ] as Array<{ id: LeaderboardMode; label: string; icon: React.ComponentType<{ className?: string }> }>
            ).map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`min-h-[42px] px-2 py-1.5 rounded-xl border text-[11px] font-bold flex flex-col sm:flex-row items-center justify-center gap-1 transition-colors cursor-pointer ${
                    active
                      ? 'bg-sky-400 text-slate-950 border-sky-300'
                      : 'bg-slate-900 border-white/10 text-slate-300 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* Sub-filters for Parcours Chrono */}
          {tab === 'chrono' && (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 flex-wrap">
                {COURSE_CHOICES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCourseId(c.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                      courseId === c.id
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                        : 'bg-slate-900 border-white/10 text-slate-300'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1">
                {[1, 2, 3].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setLaps(n)}
                    className={`w-7 h-7 rounded-lg text-[11px] font-bold border cursor-pointer ${
                      laps === n
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-slate-900 border-white/10 text-slate-300'
                    }`}
                  >
                    {n}T
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Scrollable Content */}
        <div
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-3.5 space-y-3"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          {/* Featured Context Card + 1-Tap Launch CTA */}
          {tab === 'daily' && (
            <div className="rounded-2xl bg-gradient-to-br from-amber-500/18 via-sky-500/12 to-slate-900 border border-amber-400/35 p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-bold text-amber-300 uppercase tracking-wide">
                    Défi du {dailyChallenge.dayKey}
                  </div>
                  <div className="font-display text-base font-extrabold text-white mt-0.5">
                    {dailyChallenge.courseLabel} · {dailyChallenge.laps}{' '}
                    {dailyChallenge.laps > 1 ? 'tours' : 'tour'}
                  </div>
                  <div className="text-[11px] text-slate-300 mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono-tabular">
                    <span className="text-amber-300">Or ≤ {formatChrono(chronoTargets.goldSec)}</span>
                    <span className="text-slate-200">Arg ≤ {formatChrono(chronoTargets.silverSec)}</span>
                    <span className="text-orange-300">Brz ≤ {formatChrono(chronoTargets.bronzeSec)}</span>
                  </div>
                </div>
                {todayLocal && (
                  <div className="text-right shrink-0">
                    <div className="text-[10px] text-slate-400">Ton chrono</div>
                    <div className="font-mono-tabular text-sm font-extrabold text-emerald-300">
                      {formatChrono(todayLocal.timeSec)}
                    </div>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={onLaunchDailyChallenge}
                className="mt-3 w-full min-h-[44px] py-2 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Play className="w-4 h-4 fill-slate-950" aria-hidden="true" />
                Relever le Défi du Jour
              </button>
            </div>
          )}

          {tab === 'chrono' && (
            <div className="rounded-2xl bg-slate-900/90 border border-white/10 p-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-white">
                  {getCourseDisplayName(courseId)} · {laps} {laps > 1 ? 'tours' : 'tour'}
                </div>
                <div className="text-[10px] text-slate-300 mt-0.5 flex flex-wrap items-center gap-x-2.5 font-mono-tabular">
                  <span className="text-amber-300">Or ≤ {formatChrono(chronoTargets.goldSec)}</span>
                  <span className="text-slate-200">Arg ≤ {formatChrono(chronoTargets.silverSec)}</span>
                  <span className="text-orange-300">Brz ≤ {formatChrono(chronoTargets.bronzeSec)}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onLaunchCourseChrono(courseId, laps)}
                className="shrink-0 min-h-[40px] px-3.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-slate-950" aria-hidden="true" />
                Rouler
              </button>
            </div>
          )}

          {tab === 'speed30' && (
            <div className="rounded-2xl bg-gradient-to-br from-sky-500/18 to-slate-900 border border-sky-400/35 p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-display text-sm font-extrabold text-white flex items-center gap-1.5">
                    <Gauge className="w-4 h-4 text-sky-300" aria-hidden="true" />
                    Chasse à la Vitesse (30 secondes)
                  </div>
                  <p className="text-[11px] text-slate-300 mt-0.5">
                    Attrape les risées sur la plage et claque ta meilleure pointe en 30 s !
                  </p>
                  <div className="text-[10px] mt-1 flex items-center gap-3 font-mono-tabular">
                    <span className="text-amber-300">Or ≥ 60 km/h</span>
                    <span className="text-slate-200">Arg ≥ 48</span>
                    <span className="text-orange-300">Brz ≥ 36</span>
                  </div>
                </div>
                {localRecords.bestSpeed30Kmh > 0 && (
                  <div className="text-right shrink-0">
                    <div className="text-[10px] text-slate-400">Ton record</div>
                    <div className="font-mono-tabular text-sm font-extrabold text-sky-300">
                      {localRecords.bestSpeed30Kmh.toFixed(1)} km/h
                    </div>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={onLaunchSpeed30}
                className="mt-3 w-full min-h-[44px] py-2 px-4 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-display font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Zap className="w-4 h-4" aria-hidden="true" />
                Lancer un Run Vitesse 30s
              </button>
            </div>
          )}

          {tab === 'twowheel' && (
            <div className="rounded-2xl bg-slate-900/90 border border-orange-400/30 p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="font-display text-sm font-extrabold text-white flex items-center gap-1.5">
                  <Flame className="w-4 h-4 text-orange-400" aria-hidden="true" />
                  Équilibre 2 Roues
                </div>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  Lève la roue au vent sans chavirer : le chrono démarre tout seul !
                </p>
                <div className="text-[10px] mt-1 flex items-center gap-3 font-mono-tabular">
                  <span className="text-amber-300">Or ≥ 10.0s</span>
                  <span className="text-slate-200">Arg ≥ 5.5s</span>
                  <span className="text-orange-300">Brz ≥ 2.5s</span>
                </div>
              </div>
              {localRecords.bestTwoWheelSec > 0 && (
                <div className="text-right shrink-0">
                  <div className="text-[10px] text-slate-400">Ton record</div>
                  <div className="font-mono-tabular text-sm font-extrabold text-orange-300">
                    {localRecords.bestTwoWheelSec.toFixed(1)}s
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Club Account Sign-in Status Bar */}
          <div className="rounded-xl bg-slate-900/85 border border-white/10 px-3 py-2.5 flex items-center justify-between gap-2">
            {clubUser ? (
              <>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-emerald-300 truncate">
                    Connecté · {clubUser.displayName || 'Pilote CVBM'}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Tes meilleurs scores sont publiés automatiquement au club.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onSignOutGoogle}
                  disabled={authBusy}
                  className="shrink-0 min-h-[36px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-[11px] font-semibold text-slate-200 flex items-center gap-1 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  Déco.
                </button>
              </>
            ) : (
              <>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">Publier au classement du club</div>
                  <div className="text-[10px] text-slate-400">
                    Connecte-toi avec Google pour enregistrer tes temps en ligne.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onSignInGoogle}
                  disabled={authBusy}
                  className="shrink-0 min-h-[38px] px-3 rounded-lg bg-white hover:bg-slate-100 text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  {authBusy ? '...' : 'Google'}
                </button>
              </>
            )}
          </div>

          {authError && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-400/35 px-3 py-2 text-[11px] text-rose-200">
              {authError}
            </div>
          )}

          {/* Leaderboard Table Header + Refresh */}
          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
              Top Pilotes du Club
            </span>
            <button
              type="button"
              onClick={() => void loadBoard()}
              disabled={loading}
              className="text-[11px] font-semibold text-sky-300 hover:text-sky-200 flex items-center gap-1 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              Actualiser
            </button>
          </div>

          {/* Entries */}
          {loading ? (
            <div className="py-8 text-center text-xs text-slate-400">
              Chargement du classement du club…
            </div>
          ) : loadError ? (
            <div className="py-6 text-center text-xs text-amber-300">{loadError}</div>
          ) : entries.length === 0 ? (
            <div className="rounded-2xl bg-slate-900/60 border border-white/8 py-7 px-4 text-center">
              <Trophy className="w-7 h-7 text-slate-500 mx-auto mb-2" aria-hidden="true" />
              <div className="text-xs font-bold text-slate-200">
                Aucun chrono publié dans cette catégorie !
              </div>
              <div className="text-[11px] text-slate-400 mt-1">
                Sois le premier pilote du club à signer un temps de référence.
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              {entries.map((entry, index) => {
                const rank = index + 1;
                const isMe = clubUser && entry.uid === clubUser.uid;
                const rankColor =
                  rank === 1
                    ? 'bg-amber-400 text-slate-950'
                    : rank === 2
                      ? 'bg-slate-200 text-slate-950'
                      : rank === 3
                        ? 'bg-orange-400 text-slate-950'
                        : 'bg-slate-800 text-slate-300';

                const primaryMetric =
                  tab === 'speed30'
                    ? `${entry.peakSpeedKmh.toFixed(1)} km/h`
                    : tab === 'twowheel'
                      ? `${entry.twoWheelSec.toFixed(1)} s`
                      : formatChrono(entry.timeSec);

                return (
                  <div
                    key={entry.id}
                    className={`rounded-xl px-3 py-2.5 border flex items-center justify-between gap-2.5 ${
                      isMe
                        ? 'bg-sky-500/16 border-sky-400/50'
                        : 'bg-slate-900/80 border-white/8'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-6 h-6 rounded-lg font-mono-tabular text-xs font-extrabold flex items-center justify-center shrink-0 ${rankColor}`}
                      >
                        {rank}
                      </span>
                      <span
                        className="w-2.5 h-6 rounded-full shrink-0 border border-white/20"
                        style={{ backgroundColor: entry.hullColor }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-white truncate">
                            {entry.pilotName}
                          </span>
                          <MedalChip medal={entry.medal} />
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {entry.sailNumber} · Vent {entry.windKts} nds
                          {tab !== 'speed30' && entry.peakSpeedKmh > 0
                            ? ` · Pointe ${Math.round(entry.peakSpeedKmh)} km/h`
                            : ''}
                        </div>
                      </div>
                    </div>

                    <div className="font-mono-tabular text-sm font-extrabold text-white shrink-0">
                      {primaryMetric}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
