import React, { useEffect, useRef, useState } from 'react';
import { Bell, Clock, Crown, Flag, Play, RotateCcw, Trophy, Users } from 'lucide-react';
import type { AppUiMode } from '../sim/mobileMotion';
import {
  type RaceRoomSnapshot,
  sortRaceStandings,
} from '../sim/multiplayerTypes';
import { useViewportLayout } from '../sim/useViewportLayout';

interface MultiplayerHudProps {
  uiMode: AppUiMode;
  room: RaceRoomSnapshot;
  localPlayerId: string | null;
  syncedNowMs: () => number;
  onOpenLobby: () => void;
  onStartRace: () => void;
  onLeaveRoom: () => void;
}

function formatRaceTime(sec: number | null): string {
  if (sec === null || !Number.isFinite(sec)) return '—';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const tenths = Math.floor((sec - Math.floor(sec)) * 10);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${tenths}`;
}

function formatWaitClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return m > 0 ? `${m}:${String(rem).padStart(2, '0')}` : `${rem} s`;
}

export const MultiplayerHud: React.FC<MultiplayerHudProps> = ({
  uiMode,
  room,
  localPlayerId,
  syncedNowMs,
  onOpenLobby,
  onStartRace,
  onLeaveRoom,
}) => {
  const { isShortLandscape } = useViewportLayout();
  const [countdownRem, setCountdownRem] = useState<number>(0);
  const [waitRemSec, setWaitRemSec] = useState<number>(0);
  const [showGoBanner, setShowGoBanner] = useState(false);
  const [toastAlert, setToastAlert] = useState<{ title: string; subtitle?: string } | null>(null);
  const lastSeenEventIdRef = useRef<number>(0);
  const toastTimerRef = useRef<number>(0);

  // Live waiting period countdown
  useEffect(() => {
    if (room.phase !== 'lobby' || !room.waitEndsAtMs) {
      setWaitRemSec(0);
      return;
    }
    const update = () => {
      const rem = Math.max(0, (room.waitEndsAtMs! - syncedNowMs()) / 1000);
      setWaitRemSec(rem);
    };
    update();
    const id = window.setInterval(update, 250);
    return () => window.clearInterval(id);
  }, [room.phase, room.waitEndsAtMs, syncedNowMs]);

  // Synchronized 5s grid countdown
  useEffect(() => {
    if (room.phase !== 'countdown' || !room.countdownEndsAtMs) {
      setCountdownRem(0);
      return;
    }
    const update = () => {
      const rem = Math.max(0, (room.countdownEndsAtMs! - syncedNowMs()) / 1000);
      setCountdownRem(rem);
    };
    update();
    const id = window.setInterval(update, 100);
    return () => window.clearInterval(id);
  }, [room.phase, room.countdownEndsAtMs, syncedNowMs]);

  // Brief TOP DÉPART flash
  useEffect(() => {
    if (room.phase === 'running' && room.raceStartedAtMs) {
      const elapsed = syncedNowMs() - room.raceStartedAtMs;
      if (elapsed < 1800) {
        setShowGoBanner(true);
        const t = window.setTimeout(() => setShowGoBanner(false), 1400);
        return () => window.clearTimeout(t);
      }
    }
    setShowGoBanner(false);
    return undefined;
  }, [room.phase, room.raceStartedAtMs, syncedNowMs]);

  // Live toast notification when players join / leave / wait changes ("Vous êtes maintenant 3 pilotes !")
  useEffect(() => {
    const ev = room.lastEvent;
    if (!ev || ev.id === lastSeenEventIdRef.current) return;
    lastSeenEventIdRef.current = ev.id;

    let nextToast: { title: string; subtitle?: string } | null = null;
    if (ev.kind === 'joined') {
      nextToast = {
        title: `Vous êtes maintenant ${ev.playerCount} ${
          ev.playerCount > 1 ? 'pilotes' : 'pilote'
        } !`,
        subtitle: ev.actorName ? `${ev.actorName} vient de rejoindre le salon` : undefined,
      };
    } else if (ev.kind === 'left') {
      nextToast = {
        title: `Vous êtes maintenant ${ev.playerCount} ${
          ev.playerCount > 1 ? 'pilotes' : 'pilote'
        }`,
        subtitle: ev.actorName ? `${ev.actorName} a quitté le salon` : undefined,
      };
    } else if (ev.kind === 'wait_extended') {
      nextToast = {
        title: 'Temps d’attente prolongé',
        subtitle: `${ev.playerCount} ${ev.playerCount > 1 ? 'pilotes connectés' : 'pilote connecté'}`,
      };
    } else if (ev.kind === 'waiting_more') {
      nextToast = {
        title: 'En attente d’autres pilotes',
        subtitle: 'L’organisateur peut lancer manuellement à tout moment',
      };
    }

    if (nextToast) {
      setToastAlert(nextToast);
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => setToastAlert(null), 4500);
    }
  }, [room.lastEvent]);

  useEffect(() => {
    return () => window.clearTimeout(toastTimerRef.current);
  }, []);

  const standings = sortRaceStandings(room.players);
  const localRankIdx = standings.findIndex((p) => p.id === localPlayerId);
  const localPlayer = localRankIdx >= 0 ? standings[localRankIdx] : null;
  const isHost = Boolean(localPlayerId && room.hostId === localPlayerId);
  const showPodium =
    room.phase === 'finished' || (room.phase === 'running' && Boolean(localPlayer?.finished));

  return (
    <>
      {/* Live Player-Count Notification Toast ("Vous êtes maintenant 3 pilotes !") */}
      {toastAlert && room.phase === 'lobby' && (
        <div
          className="fixed inset-x-0 z-30 flex justify-center pointer-events-none px-4"
          style={{
            top: isShortLandscape
              ? 'max(3.25rem, calc(env(safe-area-inset-top) + 2.85rem))'
              : 'max(4.5rem, calc(env(safe-area-inset-top) + 3.9rem))',
          }}
        >
          <div className="rounded-2xl bg-[#0b121e]/95 border border-emerald-400/50 px-4 py-2.5 shadow-2xl flex items-center gap-2.5 max-w-sm">
            <span className="w-7 h-7 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300 shrink-0">
              <Bell className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-extrabold text-white leading-tight">
                {toastAlert.title}
              </div>
              {toastAlert.subtitle && (
                <div className="text-[11px] text-emerald-200/90 truncate mt-0.5">
                  {toastAlert.subtitle}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Synchronized Multiplayer Countdown Banner */}
      {room.phase === 'countdown' && (
        <div className="fixed inset-x-0 top-1/4 z-30 flex flex-col items-center pointer-events-none px-4">
          <div className="rounded-2xl bg-[#0b121e]/92 border border-emerald-400/40 px-7 py-4 text-center shadow-2xl">
            <div className="text-[11px] font-bold uppercase tracking-widest text-emerald-300">
              Départ groupé · Salon {room.code}
            </div>
            <div className="text-6xl font-black font-mono tabular-nums text-white leading-none my-1">
              {Math.max(1, Math.ceil(countdownRem))}
            </div>
            <div className="text-xs font-medium text-slate-300">
              Vous êtes {room.players.length}{' '}
              {room.players.length > 1 ? 'pilotes' : 'pilote'} sur la ligne ·{' '}
              {room.settings.courseMode === 'test_2'
                ? 'Test 2 bouées'
                : room.settings.courseMode === 'test_3'
                  ? 'Test 3 bouées'
                  : room.settings.courseMode === 'triangle'
                    ? 'Triangle'
                    : 'Banane'}{' '}
              · {room.settings.laps} {room.settings.laps > 1 ? 'tours' : 'tour'}
            </div>
          </div>
        </div>
      )}

      {/* Brief TOP DÉPART flash */}
      {showGoBanner && (
        <div className="fixed inset-x-0 top-1/4 z-30 flex justify-center pointer-events-none">
          <div className="rounded-2xl bg-emerald-500 text-slate-950 px-8 py-3 font-black text-3xl tracking-wider shadow-2xl">
            TOP DÉPART !
          </div>
        </div>
      )}

      {/* Compact Live Standings + Waiting Countdown + Host Quick Launch Overlay */}
      <div
        className={`fixed z-20 pointer-events-auto ${
          uiMode === 'mobile' ? 'w-44' : 'w-60'
        }`}
        style={
          uiMode === 'mobile'
            ? {
                top: isShortLandscape
                  ? 'max(3.2rem, calc(env(safe-area-inset-top) + 2.8rem))'
                  : 'max(4.1rem, calc(env(safe-area-inset-top) + 3.55rem))',
                right: 'max(0.625rem, env(safe-area-inset-right))',
              }
            : {
                top: '5rem',
                left: '0.875rem',
              }
        }
      >
        <div className="rounded-xl bg-[#0b121e]/90 border border-white/15 shadow-lg overflow-hidden">
          <button
            type="button"
            onClick={onOpenLobby}
            className="w-full flex items-center justify-between px-2.5 py-1.5 bg-emerald-500/15 border-b border-white/10 hover:bg-emerald-500/20 transition cursor-pointer"
          >
            <span className="flex items-center gap-1.5 text-[11px] font-extrabold text-emerald-300 tracking-wide">
              <Users className="w-3.5 h-3.5" />
              {room.code} · {room.players.length}
            </span>
            <span className="text-[11px] font-mono font-bold text-white">
              {room.phase === 'lobby' && room.waitEndsAtMs && waitRemSec > 0 ? (
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <Clock className="w-3 h-3" />
                  {formatWaitClock(waitRemSec)}
                </span>
              ) : localRankIdx >= 0 ? (
                `#${localRankIdx + 1}/${standings.length}`
              ) : (
                'Salon'
              )}
            </span>
          </button>

          <div className="p-1.5 space-y-1">
            {standings.slice(0, uiMode === 'mobile' ? (isShortLandscape ? 3 : 4) : 6).map((p, idx) => {
              const isMe = p.id === localPlayerId;
              return (
                <div
                  key={p.id}
                  className={`flex items-center justify-between px-2 py-1 rounded-lg text-[11px] ${
                    isMe ? 'bg-sky-500/20 text-white font-bold' : 'text-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="w-4 font-mono text-[10px] text-slate-400">
                      {idx + 1}.
                    </span>
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-white/40 shrink-0"
                      style={{ backgroundColor: p.hullColor }}
                    />
                    <span className="truncate">{p.name}</span>
                  </div>
                  <span className="font-mono text-[10px] text-slate-300 shrink-0 ml-1">
                    {p.finished
                      ? formatRaceTime(p.finishTimeSec)
                      : room.phase === 'running'
                        ? `T${p.currentLap}/${room.settings.laps}`
                        : `${Math.round(p.speedKmh)} km/h`}
                  </span>
                </div>
              );
            })}

            {/* Direct Host Manual Start Button when warming up in lobby */}
            {room.phase === 'lobby' && isHost && (
              <button
                type="button"
                onClick={onStartRace}
                className="w-full mt-1 py-1.5 px-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-[11px] flex items-center justify-center gap-1 transition active:scale-[0.98] cursor-pointer"
              >
                <Play className="w-3 h-3 fill-current shrink-0" />
                Lancer ({room.players.length})
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Finish / Podium Modal */}
      {showPodium && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/70 p-3">
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl bg-[#0b121e] border border-amber-400/40 shadow-2xl text-white">
            <div
              className="w-full h-3.5 overflow-hidden"
              aria-hidden="true"
              style={{
                backgroundImage:
                  'conic-gradient(#f8fafc 90deg, #0f172a 90deg 180deg, #f8fafc 180deg 270deg, #0f172a 270deg)',
                backgroundSize: '14px 14px',
              }}
            />
            <div className="px-4 py-3.5 bg-amber-500/12 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Trophy className="w-6 h-6 text-amber-400 shrink-0" />
                <div>
                  <div className="font-display text-lg font-extrabold leading-tight tracking-tight">
                    {localRankIdx === 0
                      ? 'VICTOIRE · 1er !'
                      : localRankIdx === 1
                        ? 'ARRIVÉE · 2e place !'
                        : localRankIdx === 2
                          ? 'ARRIVÉE · 3e place !'
                          : localRankIdx > 2
                            ? `ARRIVÉE · ${localRankIdx + 1}e place`
                            : 'ARRIVÉE DE LA MANCHE !'}
                  </div>
                  <div className="text-[11px] text-slate-300 mt-0.5">
                    Salon {room.code} ·{' '}
                    {room.settings.courseMode === 'test_2'
                      ? 'Test 2 bouées'
                      : room.settings.courseMode === 'test_3'
                        ? 'Test 3 bouées'
                        : room.settings.courseMode === 'triangle'
                          ? 'Triangle'
                          : 'Banane'}{' '}
                    · {room.settings.laps} {room.settings.laps > 1 ? 'tours' : 'tour'}
                  </div>
                </div>
              </div>
              <Flag className="w-5 h-5 text-emerald-300 shrink-0" />
            </div>

            <div className="p-4 space-y-2 max-h-72 overflow-y-auto">
              {standings.map((p, idx) => {
                const isMe = p.id === localPlayerId;
                const badgeColor =
                  idx === 0
                    ? 'bg-amber-400 text-slate-950'
                    : idx === 1
                      ? 'bg-slate-300 text-slate-950'
                      : idx === 2
                        ? 'bg-orange-400 text-slate-950'
                        : 'bg-slate-800 text-slate-300';
                return (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between px-3 py-2 rounded-xl border ${
                      isMe
                        ? 'bg-sky-500/20 border-sky-400/40'
                        : 'bg-slate-900/90 border-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-6 h-6 rounded-lg text-xs font-black flex items-center justify-center shrink-0 ${badgeColor}`}
                      >
                        {idx + 1}
                      </span>
                      <span
                        className="w-3 h-3 rounded-full border border-white/40 shrink-0"
                        style={{ backgroundColor: p.hullColor }}
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-bold truncate flex items-center gap-1">
                          {p.name}
                          {p.isHost && <Crown className="w-3 h-3 text-amber-400 shrink-0" />}
                        </div>
                        <div className="text-[10px] font-mono text-slate-400">
                          Voile {p.sailSizeId}m² · #{p.sailNumber}
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-mono text-xs font-bold shrink-0">
                      {p.finished ? (
                        <span className="text-emerald-300">
                          {formatRaceTime(p.finishTimeSec)}
                        </span>
                      ) : (
                        <span className="text-slate-400">
                          Tour {p.currentLap}/{room.settings.laps}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="p-4 pt-2 flex flex-col sm:flex-row gap-2 border-t border-white/10">
              {isHost ? (
                <button
                  type="button"
                  onClick={onStartRace}
                  className="flex-1 h-11 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Revanche (5s)
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenLobby}
                  className="flex-1 h-11 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-sm cursor-pointer"
                >
                  Retour au salon
                </button>
              )}
              <button
                type="button"
                onClick={onLeaveRoom}
                className="h-11 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-slate-200 cursor-pointer"
              >
                Quitter
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
