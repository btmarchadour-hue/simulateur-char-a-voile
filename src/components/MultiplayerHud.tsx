import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Flag,
  LocateFixed,
  MessageCircle,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Share2,
  SlidersHorizontal,
  Trophy,
  Users,
} from 'lucide-react';
import type { AppUiMode } from '../sim/mobileMotion';
import {
  QUICK_CHAT_PRESETS,
  type RaceChatMessage,
  type RaceRoomSnapshot,
  sortRaceStandings,
  sortSeriesStandings,
} from '../sim/multiplayerTypes';
import { useViewportLayout } from '../sim/useViewportLayout';

interface MultiplayerHudProps {
  uiMode: AppUiMode;
  room: RaceRoomSnapshot;
  localPlayerId: string | null;
  syncedNowMs: () => number;
  latestChat: RaceChatMessage | null;
  onOpenLobby: () => void;
  onToggleReady: (ready: boolean) => void;
  onSendChat: (text: string) => void;
  onStartRace: () => void;
  onReturnToLobby: () => void;
  onExtendWaitTimer: (extraSec?: number) => void;
  onSetWaitTimer: (waitSec: number | null) => void;
  onAlignOnGrid: () => void;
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
  latestChat,
  onOpenLobby,
  onToggleReady,
  onSendChat,
  onStartRace,
  onReturnToLobby,
  onExtendWaitTimer,
  onSetWaitTimer,
  onAlignOnGrid,
  onLeaveRoom,
}) => {
  const { isShortLandscape } = useViewportLayout();
  const [countdownRem, setCountdownRem] = useState<number>(0);
  const [waitRemSec, setWaitRemSec] = useState<number>(0);
  const [showGoBanner, setShowGoBanner] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [quickChatOpen, setQuickChatOpen] = useState(false);
  const [podiumTab, setPodiumTab] = useState<'heat' | 'series'>('heat');
  const [toastAlert, setToastAlert] = useState<{
    title: string;
    subtitle?: string;
    accent?: 'emerald' | 'sky';
  } | null>(null);
  const lastSeenEventIdRef = useRef<number>(0);
  const lastSeenChatIdRef = useRef<number>(0);
  const toastTimerRef = useRef<number>(0);

  // Reset podium tab to current heat each time a new race finishes
  useEffect(() => {
    if (room.phase === 'finished') {
      setPodiumTab('heat');
    }
    if (room.phase !== 'lobby') {
      setQuickChatOpen(false);
    }
  }, [room.phase, room.heatNumber]);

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

  // Live toast notification when players join / ready / all_ready / leave
  useEffect(() => {
    const ev = room.lastEvent;
    if (!ev || ev.id === lastSeenEventIdRef.current) return;
    lastSeenEventIdRef.current = ev.id;

    let nextToast: { title: string; subtitle?: string; accent?: 'emerald' | 'sky' } | null = null;
    if (ev.kind === 'all_ready') {
      nextToast = {
        title: `Tous les pilotes sont prêts (${ev.playerCount}) !`,
        subtitle: 'L’organisateur peut lancer le départ',
        accent: 'emerald',
      };
    } else if (ev.kind === 'ready' && ev.actorName) {
      nextToast = {
        title: `${ev.actorName} est prêt sur la grille`,
        accent: 'emerald',
      };
    } else if (ev.kind === 'joined') {
      nextToast = {
        title: `Vous êtes maintenant ${ev.playerCount} ${
          ev.playerCount > 1 ? 'pilotes' : 'pilote'
        } sur la plage !`,
        subtitle: ev.actorName ? `${ev.actorName} vient d’arriver sur la grille` : undefined,
        accent: 'emerald',
      };
    } else if (ev.kind === 'left') {
      nextToast = {
        title: `Vous êtes maintenant ${ev.playerCount} ${
          ev.playerCount > 1 ? 'pilotes' : 'pilote'
        }`,
        subtitle: ev.actorName ? `${ev.actorName} a quitté le salon` : undefined,
        accent: 'sky',
      };
    } else if (ev.kind === 'wait_extended') {
      nextToast = {
        title: 'Temps d’attente prolongé',
        subtitle: `${ev.playerCount} ${ev.playerCount > 1 ? 'pilotes sur la plage' : 'pilote sur la plage'}`,
        accent: 'sky',
      };
    } else if (ev.kind === 'waiting_more') {
      nextToast = {
        title: 'En attente d’autres pilotes',
        subtitle: 'L’organisateur peut lancer manuellement à tout moment',
        accent: 'sky',
      };
    }

    if (nextToast) {
      setToastAlert(nextToast);
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => setToastAlert(null), 4000);
    }
  }, [room.lastEvent]);

  // Brief non-blocking chat toast when any pilot taps a Quick-Chat pill
  useEffect(() => {
    if (!latestChat || latestChat.id === lastSeenChatIdRef.current) return;
    lastSeenChatIdRef.current = latestChat.id;
    setToastAlert({
      title: `${latestChat.senderName} : « ${latestChat.text} »`,
      accent: 'sky',
    });
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastAlert(null), 3400);
  }, [latestChat]);

  useEffect(() => {
    return () => window.clearTimeout(toastTimerRef.current);
  }, []);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleShareInvite = async () => {
    const url = new URL(window.location.href);
    url.searchParams.set('course', room.code);
    const shareUrl = url.toString();
    try {
      if (navigator.share) {
        await navigator.share({
          title: `Course Char à Voile · Salon ${room.code}`,
          text: `Rejoins-moi sur la plage pour la course ! Code : ${room.code}`,
          url: shareUrl,
        });
        return;
      }
    } catch {
      // Fall back to clipboard copy
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedInvite(true);
      window.setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      // ignore
    }
  };

  const standings = sortRaceStandings(room.players);
  const seriesStandings = sortSeriesStandings(room.players);
  const localRankIdx = standings.findIndex((p) => p.id === localPlayerId);
  const localPlayer = localRankIdx >= 0 ? standings[localRankIdx] : null;
  const hostPlayer = room.players.find((p) => p.id === room.hostId);
  const isHost = Boolean(localPlayerId && room.hostId === localPlayerId);
  const localGridNumber = (localPlayer?.gridSlot ?? 0) + 1;
  const playerCount = room.players.length;
  const connectedPlayers = room.players.filter((p) => p.connected !== false);
  const readyCount = connectedPlayers.filter((p) => p.ready).length;
  const allReady = connectedPlayers.length >= 2 && readyCount === connectedPlayers.length;
  const heatNumber = room.heatNumber ?? 1;
  const showPodium =
    room.phase === 'finished' || (room.phase === 'running' && Boolean(localPlayer?.finished));

  const showSideStandingsCard = uiMode === 'pc' || room.phase !== 'lobby';

  return (
    <>
      {/* On-Beach Staging & Starting Grid Dock (visible while waiting on the beach in lobby phase) */}
      {room.phase === 'lobby' && (
        <div
          className="fixed inset-x-0 z-20 flex flex-col items-center pointer-events-none px-2.5 gap-1.5"
          style={{
            top:
              uiMode === 'mobile'
                ? isShortLandscape
                  ? 'max(3.15rem, calc(env(safe-area-inset-top) + 2.75rem))'
                  : 'max(4.15rem, calc(env(safe-area-inset-top) + 3.6rem))'
                : '4.1rem',
          }}
        >
          <div
            className={`pointer-events-auto w-full max-w-xl rounded-2xl bg-[#0b121e]/92 border shadow-2xl px-3 py-2 text-white ${
              allReady ? 'border-emerald-400/70' : 'border-emerald-400/35'
            }`}
          >
            {/* Top row: Code + Invite + Pilot/Ready count + Grid snap + Quick-chat + Settings */}
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={() => void handleCopyCode()}
                  title="Copier le code du salon"
                  className="h-7 px-2 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 font-mono text-xs font-black tracking-[0.16em] text-sky-200 flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  {room.code}
                  {copiedCode ? (
                    <Check className="w-3 h-3 text-emerald-300" />
                  ) : (
                    <Copy className="w-3 h-3 text-sky-300/80" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => void handleShareInvite()}
                  className="h-7 px-2 rounded-lg bg-white/8 hover:bg-white/15 border border-white/15 text-[11px] font-bold text-slate-100 flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  {copiedInvite ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-300" />
                      Copié
                    </>
                  ) : (
                    <>
                      <Share2 className="w-3 h-3 text-sky-300" />
                      Inviter
                    </>
                  )}
                </button>

                <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-extrabold text-emerald-300 truncate">
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  {heatNumber > 1 ? `M${heatNumber} · ` : ''}
                  {playerCount} {playerCount > 1 ? 'pilotes' : 'pilote'} · {readyCount}/
                  {connectedPlayers.length} prêts
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {room.waitEndsAtMs && waitRemSec > 0 && (
                  <span className="h-7 px-2 rounded-lg bg-amber-400/15 border border-amber-400/40 font-mono text-xs font-extrabold text-amber-300 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {formatWaitClock(waitRemSec)}
                  </span>
                )}

                <button
                  type="button"
                  onClick={onAlignOnGrid}
                  title="Me replacer dans ma case de la grille de départ"
                  className="h-7 px-2 rounded-lg bg-emerald-500/18 hover:bg-emerald-500/28 border border-emerald-400/40 text-[11px] font-bold text-emerald-200 flex items-center gap-1 cursor-pointer"
                >
                  <LocateFixed className="w-3 h-3 shrink-0" />
                  {isShortLandscape ? `#${localGridNumber}` : `Grille #${localGridNumber}`}
                </button>

                <button
                  type="button"
                  onClick={() => setQuickChatOpen((v) => !v)}
                  aria-label="Messages rapides"
                  title="Messages rapides"
                  className={`h-7 w-7 rounded-lg border flex items-center justify-center cursor-pointer ${
                    quickChatOpen
                      ? 'bg-sky-500/25 border-sky-400/50 text-sky-200'
                      : 'bg-white/8 hover:bg-white/15 border-white/15 text-slate-200'
                  }`}
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={onOpenLobby}
                  aria-label="Réglages du salon"
                  title="Réglages du salon"
                  className="h-7 w-7 rounded-lg bg-white/8 hover:bg-white/15 border border-white/15 flex items-center justify-center text-slate-200 cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Expandable 1-Tap Quick-Chat Strip (zero keyboard, auto-closes on send!) */}
            {quickChatOpen && (
              <div className="mt-2 pt-2 border-t border-white/10 flex flex-wrap items-center gap-1.5">
                {QUICK_CHAT_PRESETS.map((phrase) => (
                  <button
                    key={phrase}
                    type="button"
                    onClick={() => {
                      onSendChat(phrase);
                      setQuickChatOpen(false);
                    }}
                    className="h-7 px-2.5 rounded-lg bg-slate-900 hover:bg-sky-500/25 border border-white/15 text-[11px] font-bold text-slate-100 cursor-pointer"
                  >
                    {phrase}
                  </button>
                ))}
              </div>
            )}

            {/* Second row: 1-Tap Ready Toggle + Host Launch OR Guest Status */}
            <div className="mt-2 pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={() => onToggleReady(!localPlayer?.ready)}
                  className={`h-8 px-3 rounded-xl font-extrabold text-xs flex items-center gap-1.5 border transition active:scale-[0.98] cursor-pointer shrink-0 ${
                    localPlayer?.ready
                      ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200'
                      : 'bg-white/10 hover:bg-white/15 border-white/20 text-white'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  {localPlayer?.ready ? 'Prêt ✓' : 'Je suis prêt'}
                </button>

                {isHost && !isShortLandscape && room.waitEndsAtMs && waitRemSec > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => onExtendWaitTimer(30)}
                      className="h-8 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/15 text-[11px] font-bold text-sky-200 flex items-center gap-0.5 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      30s
                    </button>
                    <button
                      type="button"
                      onClick={() => onSetWaitTimer(null)}
                      className="h-8 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/15 text-[11px] font-bold text-slate-200 flex items-center gap-1 cursor-pointer"
                    >
                      <Pause className="w-3 h-3" />
                      Manuel
                    </button>
                  </>
                )}

                {!isHost && (
                  <span className="text-[11px] text-slate-300 truncate">
                    {room.waitEndsAtMs && waitRemSec > 0
                      ? `Départ dans ${formatWaitClock(waitRemSec)}`
                      : `Échauffement libre · ${hostPlayer?.name ?? "L'organisateur"} lance le départ`}
                  </span>
                )}
              </div>

              {isHost && (
                <button
                  type="button"
                  onClick={onStartRace}
                  className={`h-8 px-3.5 rounded-xl text-slate-950 font-extrabold text-xs flex items-center gap-1.5 shadow transition active:scale-[0.98] cursor-pointer shrink-0 ${
                    allReady
                      ? 'bg-emerald-400 hover:bg-emerald-300 ring-2 ring-emerald-300/50'
                      : 'bg-emerald-500 hover:bg-emerald-400'
                  }`}
                >
                  <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                  {allReady
                    ? `Tous prêts · Lancer (${playerCount})`
                    : `Lancer M${heatNumber} (${playerCount})`}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Live Notification / Quick-Chat Toast */}
      {toastAlert && room.phase !== 'countdown' && (
        <div
          className="fixed inset-x-0 z-30 flex justify-center pointer-events-none px-4"
          style={{
            top:
              room.phase === 'lobby'
                ? isShortLandscape
                  ? 'max(8.2rem, calc(env(safe-area-inset-top) + 7.7rem))'
                  : uiMode === 'mobile'
                    ? 'max(11.1rem, calc(env(safe-area-inset-top) + 10.4rem))'
                    : '10.2rem'
                : uiMode === 'mobile'
                  ? 'max(4.5rem, calc(env(safe-area-inset-top) + 4rem))'
                  : '4.6rem',
          }}
        >
          <div
            className={`rounded-2xl bg-[#0b121e]/95 border px-4 py-2.5 shadow-2xl flex items-center gap-2.5 max-w-sm ${
              toastAlert.accent === 'sky' ? 'border-sky-400/50' : 'border-emerald-400/50'
            }`}
          >
            <span
              className={`w-7 h-7 rounded-xl border flex items-center justify-center shrink-0 ${
                toastAlert.accent === 'sky'
                  ? 'bg-sky-500/20 border-sky-400/40 text-sky-300'
                  : 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
              }`}
            >
              {toastAlert.accent === 'sky' ? (
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Bell className="w-4 h-4" aria-hidden="true" />
              )}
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
              Manche {heatNumber} · Place #{localGridNumber} · Salon {room.code}
            </div>
            <div className="text-6xl font-black font-mono tabular-nums text-white leading-none my-1">
              {Math.max(1, Math.ceil(countdownRem))}
            </div>
            <div className="text-xs font-medium text-slate-300">
              Vous êtes {room.players.length}{' '}
              {room.players.length > 1 ? 'pilotes' : 'pilote'} alignés · Surveille les feux du
              portique !
            </div>
          </div>
        </div>
      )}

      {/* Brief TOP DÉPART flash */}
      {showGoBanner && (
        <div className="fixed inset-x-0 top-1/4 z-30 flex justify-center pointer-events-none">
          <div className="rounded-2xl bg-emerald-500 text-slate-950 px-8 py-3 font-black text-3xl tracking-wider shadow-2xl">
            TOP DÉPART · M{heatNumber} !
          </div>
        </div>
      )}

      {/* Compact Live Standings / Grid Roster Overlay (always on PC; on Mobile shown during race/countdown) */}
      {showSideStandingsCard && (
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
                {room.phase === 'lobby'
                  ? `Grille M${heatNumber} · ${room.code}`
                  : `M${heatNumber} · ${room.code}`}
              </span>
              <span className="text-[11px] font-mono font-bold text-white">
                {room.phase === 'lobby' && room.waitEndsAtMs && waitRemSec > 0 ? (
                  <span className="inline-flex items-center gap-1 text-amber-300">
                    <Clock className="w-3 h-3" />
                    {formatWaitClock(waitRemSec)}
                  </span>
                ) : localRankIdx >= 0 ? (
                  room.phase === 'lobby'
                    ? `${readyCount}/${connectedPlayers.length} ✓`
                    : `#${localRankIdx + 1}/${standings.length}`
                ) : (
                  'Salon'
                )}
              </span>
            </button>

            <div className="p-1.5 space-y-1">
              {(room.phase === 'lobby' ? room.players : standings)
                .slice(0, uiMode === 'mobile' ? (isShortLandscape ? 3 : 4) : 6)
                .map((p, idx) => {
                  const isMe = p.id === localPlayerId;
                  return (
                    <div
                      key={p.id}
                      className={`flex items-center justify-between px-2 py-1 rounded-lg text-[11px] ${
                        isMe ? 'bg-sky-500/20 text-white font-bold' : 'text-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="w-5 font-mono text-[10px] text-slate-400">
                          {room.phase === 'lobby' ? `P${p.gridSlot + 1}` : `${idx + 1}.`}
                        </span>
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-white/40 shrink-0"
                          style={{ backgroundColor: p.hullColor }}
                        />
                        <span className="truncate">{p.name}</span>
                      </div>
                      <span className="font-mono text-[10px] text-slate-300 shrink-0 ml-1">
                        {p.finished ? (
                          formatRaceTime(p.finishTimeSec)
                        ) : room.phase === 'running' ? (
                          `T${p.currentLap}/${room.settings.laps}`
                        ) : p.ready ? (
                          <span className="text-emerald-300 font-bold">Prêt ✓</span>
                        ) : p.speedKmh < 2 ? (
                          'Grille'
                        ) : (
                          `${Math.round(p.speedKmh)} km/h`
                        )}
                      </span>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* Finish / Podium Modal with Heat Standings & FISLY Series Classification */}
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
                      ? `VICTOIRE · Manche ${heatNumber} !`
                      : localRankIdx === 1
                        ? `ARRIVÉE · 2e (Manche ${heatNumber})`
                        : localRankIdx === 2
                          ? `ARRIVÉE · 3e (Manche ${heatNumber})`
                          : localRankIdx > 2
                            ? `ARRIVÉE · ${localRankIdx + 1}e (M${heatNumber})`
                            : `ARRIVÉE · Manche ${heatNumber}`}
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

            {/* 2-Tab Switch: Current Heat vs FISLY Cumulative Series */}
            <div className="px-4 pt-3 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPodiumTab('heat')}
                className={`flex-1 h-9 rounded-lg text-xs font-bold border transition cursor-pointer ${
                  podiumTab === 'heat'
                    ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                    : 'bg-slate-900 border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                Manche {heatNumber}
              </button>
              <button
                type="button"
                onClick={() => setPodiumTab('series')}
                className={`flex-1 h-9 rounded-lg text-xs font-bold border transition cursor-pointer ${
                  podiumTab === 'series'
                    ? 'bg-amber-400/20 border-amber-400/50 text-amber-200'
                    : 'bg-slate-900 border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                Général série ({heatNumber}M)
              </button>
            </div>

            <div className="p-4 space-y-2 max-h-68 overflow-y-auto">
              {(podiumTab === 'heat' ? standings : seriesStandings).map((p, idx) => {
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
                          {podiumTab === 'series'
                            ? `${p.racesCompleted} manche${p.racesCompleted > 1 ? 's' : ''} · ${p.wins} victoire${p.wins > 1 ? 's' : ''}`
                            : `Voile ${p.sailSizeId}m² · #${p.sailNumber}`}
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-mono text-xs font-bold shrink-0">
                      {podiumTab === 'series' ? (
                        <span className="text-amber-300">
                          {p.racesCompleted > 0
                            ? `${p.seriesPoints} pt${p.seriesPoints > 1 ? 's' : ''}`
                            : '—'}
                        </span>
                      ) : p.finished ? (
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
              {podiumTab === 'series' && (
                <p className="text-[10px] text-slate-400 text-center pt-1">
                  Barème FISLY : 1er = 1 pt, 2e = 2 pts… le plus petit total mène la série.
                </p>
              )}
            </div>

            {/* Quick-Chat reaction row right on the podium ("Bien joué !", "Encore une ?") */}
            <div className="px-4 pb-2 flex flex-wrap gap-1.5 justify-center">
              {(['Bien joué !', 'Beau départ !', 'Encore une ?'] as const).map((phrase) => (
                <button
                  key={phrase}
                  type="button"
                  onClick={() => onSendChat(phrase)}
                  className="h-7 px-2.5 rounded-lg bg-white/8 hover:bg-sky-500/20 border border-white/12 text-[11px] font-bold text-slate-200 cursor-pointer"
                >
                  {phrase}
                </button>
              ))}
            </div>

            <div className="p-4 pt-2 flex flex-col sm:flex-row gap-2 border-t border-white/10">
              {isHost ? (
                <>
                  <button
                    type="button"
                    onClick={onStartRace}
                    className="flex-1 h-11 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Manche {heatNumber + 1} (5s)
                  </button>
                  <button
                    type="button"
                    onClick={onReturnToLobby}
                    className="h-11 px-3.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-xs font-bold text-sky-200 cursor-pointer"
                  >
                    Retour grille
                  </button>
                </>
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
