import React, { useEffect, useState } from 'react';
import { Crown, Flag, RotateCcw, Trophy, Users } from 'lucide-react';
import type { AppUiMode } from '../sim/mobileMotion';
import {
  type RaceRoomSnapshot,
  sortRaceStandings,
} from '../sim/multiplayerTypes';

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

export const MultiplayerHud: React.FC<MultiplayerHudProps> = ({
  uiMode,
  room,
  localPlayerId,
  syncedNowMs,
  onOpenLobby,
  onStartRace,
  onLeaveRoom,
}) => {
  const [countdownRem, setCountdownRem] = useState<number>(0);
  const [showGoBanner, setShowGoBanner] = useState(false);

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

  const standings = sortRaceStandings(room.players);
  const localRankIdx = standings.findIndex((p) => p.id === localPlayerId);
  const localPlayer = localRankIdx >= 0 ? standings[localRankIdx] : null;
  const isHost = Boolean(localPlayerId && room.hostId === localPlayerId);
  const showPodium =
    room.phase === 'finished' || (room.phase === 'running' && Boolean(localPlayer?.finished));

  return (
    <>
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
              {room.settings.courseMode === 'test_2'
                ? 'Test 2 bouées'
                : room.settings.courseMode === 'test_3'
                  ? 'Test 3 bouées'
                  : room.settings.courseMode === 'triangle'
                    ? 'Triangle'
                    : 'Banane'}{' '}
              · {room.settings.laps} {room.settings.laps > 1 ? 'tours' : 'tour'} ·{' '}
              {room.players.length} chars sur la ligne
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

      {/* Compact Live Standings Overlay (Mobile: slim top-right chip below top bar; PC: neat left card) */}
      <div
        className={`fixed z-20 pointer-events-auto ${
          uiMode === 'mobile'
            ? 'top-16 right-2.5 w-44'
            : 'top-20 left-3.5 w-60'
        }`}
      >
        <div className="rounded-xl bg-[#0b121e]/90 border border-white/15 shadow-lg overflow-hidden">
          <button
            type="button"
            onClick={onOpenLobby}
            className="w-full flex items-center justify-between px-2.5 py-1.5 bg-emerald-500/15 border-b border-white/10 hover:bg-emerald-500/20 transition"
          >
            <span className="flex items-center gap-1.5 text-[11px] font-extrabold text-emerald-300 tracking-wide">
              <Users className="w-3.5 h-3.5" />
              {room.code} · {room.players.length}
            </span>
            <span className="text-[11px] font-mono font-bold text-white">
              {localRankIdx >= 0 ? `#${localRankIdx + 1}/${standings.length}` : 'Salon'}
            </span>
          </button>

          <div className="p-1.5 space-y-1">
            {standings.slice(0, uiMode === 'mobile' ? 4 : 6).map((p, idx) => {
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
          </div>
        </div>
      </div>

      {/* Finish / Podium Modal */}
      {showPodium && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/70 p-3">
          <div className="w-full max-w-md rounded-2xl bg-[#0b121e] border border-amber-400/40 shadow-2xl text-white overflow-hidden">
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
                  className="flex-1 h-11 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="w-4 h-4" />
                  Revanche (5s)
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenLobby}
                  className="flex-1 h-11 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-sm"
                >
                  Retour au salon
                </button>
              )}
              <button
                type="button"
                onClick={onLeaveRoom}
                className="h-11 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-slate-200"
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
